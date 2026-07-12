const Airtable = require('airtable');

const base = new Airtable({ apiKey: process.env.AIRTABLE_API_KEY }).base(
  process.env.AIRTABLE_BASE_ID
);

const LEADS = process.env.AIRTABLE_TABLE_LEADS || 'Leads';
const CONVERSATIONS = process.env.AIRTABLE_TABLE_CONVERSATIONS || 'Conversations';
const PRODUCTS = process.env.AIRTABLE_TABLE_PRODUCTS || 'Products';
const ORDERS = process.env.AIRTABLE_TABLE_ORDERS || 'Orders';

/**
 * Find an existing lead by channel + external customer id (phone number / IG PSID / FB PSID).
 * Creates a new lead record if none exists. This is the "universal capture" entry point -
 * every inbound message from any channel lands here first.
 */
async function findOrCreateLead({ channel, externalId, name }) {
  const existing = await base(LEADS)
    .select({
      filterByFormula: `AND({Channel} = "${channel}", {ExternalId} = "${externalId}")`,
      maxRecords: 1,
    })
    .firstPage();

  if (existing.length > 0) return existing[0];

  const created = await base(LEADS).create([
    {
      fields: {
        Channel: channel,
        ExternalId: externalId,
        Name: name || 'Unknown',
        Stage: 'new',
        OrderType: 'unknown',
        CreatedAt: new Date().toISOString(),
        LastActivityAt: new Date().toISOString(),
      },
    },
  ]);
  return created[0];
}

async function updateLead(leadId, fields) {
  return base(LEADS).update(leadId, {
    ...fields,
    LastActivityAt: new Date().toISOString(),
  });
}

async function getLead(leadId) {
  return base(LEADS).find(leadId);
}

/**
 * Append a single message (inbound or outbound) to the Conversations table.
 * Keeping conversation history flat and queryable by LeadId makes it trivial
 * to feed the full thread back into Claude for context on every turn.
 */
async function logMessage({ leadId, direction, channel, text, meta }) {
  return base(CONVERSATIONS).create([
    {
      fields: {
        LeadId: [leadId],
        Direction: direction, // 'inbound' | 'outbound'
        Channel: channel,
        Text: text,
        Meta: meta ? JSON.stringify(meta) : '',
        Timestamp: new Date().toISOString(),
      },
    },
  ]);
}

async function getConversationHistory(leadId, limit = 20) {
  const records = await base(CONVERSATIONS)
    .select({
      filterByFormula: `{LeadId} = "${leadId}"`,
      sort: [{ field: 'Timestamp', direction: 'asc' }],
      maxRecords: limit,
    })
    .all();

  return records.map((r) => ({
    role: r.fields.Direction === 'inbound' ? 'user' : 'assistant',
    content: r.fields.Text,
  }));
}

/**
 * Product catalog search over the Airtable mirror of Shopify inventory.
 * Filters are applied on the AI-generated tag fields (Occasion, ColorFamily, etc)
 * that get populated by the Shopify sync worker - see services/shopify.js
 */
async function searchProducts({ occasion, colorFamily, style, minPrice, maxPrice, inStockOnly = true }) {
  const clauses = [];
  if (occasion) clauses.push(`FIND("${occasion}", {Occasion}) > 0`);
  if (colorFamily) clauses.push(`FIND("${colorFamily}", {ColorFamily}) > 0`);
  if (style) clauses.push(`FIND("${style}", {Style}) > 0`);
  if (minPrice) clauses.push(`{Price} >= ${minPrice}`);
  if (maxPrice) clauses.push(`{Price} <= ${maxPrice}`);
  if (inStockOnly) clauses.push(`{InStock} = 1`);

  const formula = clauses.length ? `AND(${clauses.join(',')})` : '';

  const records = await base(PRODUCTS)
    .select({
      filterByFormula: formula,
      maxRecords: 8,
    })
    .all();

  return records.map((r) => ({
    id: r.id,
    title: r.fields.Title,
    price: r.fields.Price,
    imageUrl: r.fields.ImageUrl,
    productUrl: r.fields.ProductUrl,
    variantId: r.fields.ShopifyVariantId,
    occasion: r.fields.Occasion,
    colorFamily: r.fields.ColorFamily,
    style: r.fields.Style,
    inStock: r.fields.InStock,
  }));
}

async function upsertProductFromShopify(product) {
  const existing = await base(PRODUCTS)
    .select({
      filterByFormula: `{ShopifyProductId} = "${product.shopifyProductId}"`,
      maxRecords: 1,
    })
    .firstPage();

  if (existing.length > 0) {
    return base(PRODUCTS).update(existing[0].id, { fields: product.fields });
  }
  return base(PRODUCTS).create([{ fields: product.fields }]);
}

async function createOrder({ leadId, orderType, lineItems, totalBeforeDiscount, discountPercent, checkoutUrl, companyName, gstNumber }) {
  return base(ORDERS).create([
    {
      fields: {
        LeadId: [leadId],
        OrderType: orderType,
        LineItemsJson: JSON.stringify(lineItems),
        TotalBeforeDiscount: totalBeforeDiscount,
        DiscountPercent: discountPercent || 0,
        CheckoutUrl: checkoutUrl,
        CompanyName: companyName || '',
        GSTNumber: gstNumber || '',
        Status: 'checkout_sent',
        CreatedAt: new Date().toISOString(),
      },
    },
  ]);
}

module.exports = {
  findOrCreateLead,
  updateLead,
  getLead,
  logMessage,
  getConversationHistory,
  searchProducts,
  upsertProductFromShopify,
  createOrder,
};
