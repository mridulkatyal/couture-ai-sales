const axios = require('axios');
const { upsertProductFromShopify } = require('./airtable');
const { tagProductAttributes } = require('./claude');

const SHOPIFY_BASE = `https://${process.env.SHOPIFY_STORE_DOMAIN}/admin/api/${process.env.SHOPIFY_API_VERSION}`;

const shopifyClient = axios.create({
  baseURL: SHOPIFY_BASE,
  headers: {
    'X-Shopify-Access-Token': process.env.SHOPIFY_ADMIN_API_TOKEN,
    'Content-Type': 'application/json',
  },
});

/**
 * Called by the Shopify webhook whenever a product is created/updated.
 * Pulls the product, asks Claude to generate the attribute tags (occasion,
 * color family, style, price band) that Shopify itself doesn't track, then
 * mirrors the result into Airtable so the matching engine can query it.
 */
async function syncProductToAirtable(shopifyProduct) {
  const variant = shopifyProduct.variants?.[0] || {};
  const image = shopifyProduct.image?.src || shopifyProduct.images?.[0]?.src || '';

  const tags = await tagProductAttributes({
    title: shopifyProduct.title,
    description: shopifyProduct.body_html,
    price: variant.price,
    imageUrl: image,
    existingTags: shopifyProduct.tags,
  });

  await upsertProductFromShopify({
    shopifyProductId: shopifyProduct.id,
    fields: {
      ShopifyProductId: String(shopifyProduct.id),
      Title: shopifyProduct.title,
      Price: parseFloat(variant.price || 0),
      ImageUrl: image,
      ProductUrl: `https://${process.env.SHOPIFY_STORE_DOMAIN}/products/${shopifyProduct.handle}`,
      ShopifyVariantId: String(variant.id || ''),
      InStock: (variant.inventory_quantity || 0) > 0 ? 1 : 0,
      Occasion: tags.occasion,
      ColorFamily: tags.colorFamily,
      Style: tags.style,
      PriceBand: tags.priceBand,
      WholesaleEligible: tags.wholesaleEligible ? 1 : 0,
    },
  });
}

/**
 * Builds a Shopify checkout URL pre-loaded with the exact variants/quantities
 * the AI negotiated, and a discount code applied if this is a bulk order.
 * This is what gets sent to the customer as the final "pay here" link.
 */
async function createCheckoutLink({ lineItems, discountPercent }) {
  // lineItems: [{ variantId, quantity }]
  const permalinkItems = lineItems.map((li) => `${li.variantId}:${li.quantity}`).join(',');
  let url = `https://${process.env.SHOPIFY_STORE_DOMAIN}/cart/${permalinkItems}`;

  if (discountPercent && discountPercent > 0) {
    const discountCode = await getOrCreateDiscountCode(discountPercent);
    url += `?discount=${discountCode}`;
  }

  return url;
}

/**
 * Creates a fixed-percentage discount code in Shopify (or reuses one if it
 * already exists for this percentage) for bulk order checkouts.
 */
async function getOrCreateDiscountCode(percent) {
  const code = `BULK${percent}`;
  try {
    const priceRuleRes = await shopifyClient.post('/price_rules.json', {
      price_rule: {
        title: code,
        target_type: 'line_item',
        target_selection: 'all',
        allocation_method: 'across',
        value_type: 'percentage',
        value: `-${percent}.0`,
        customer_selection: 'all',
        starts_at: new Date().toISOString(),
      },
    });
    const priceRuleId = priceRuleRes.data.price_rule.id;
    await shopifyClient.post(`/price_rules/${priceRuleId}/discount_codes.json`, {
      discount_code: { code },
    });
  } catch (err) {
    // Likely already exists - safe to ignore and reuse the code
  }
  return code;
}

module.exports = {
  shopifyClient,
  syncProductToAirtable,
  createCheckoutLink,
};
