const Anthropic = require('@anthropic-ai/sdk');

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const MODEL = 'claude-sonnet-4-6';

function extractJson(text) {
  const cleaned = text.replace(/```json|```/g, '').trim();
  return JSON.parse(cleaned);
}

/**
 * Reads the customer's message(s) and pulls structured requirement fields.
 * Also detects order type (retail vs bulk) and bulk-specific fields
 * (company name, GST number) as soon as the customer mentions them.
 */
async function extractRequirements(conversationHistory) {
  const system = `You are analyzing a customer conversation for an Indian luxury ethnic wear brand (KATYALS Couture).
Extract structured requirements. Respond with ONLY a JSON object, no preamble, no markdown fences:
{
  "occasion": string or null (e.g. "wedding", "reception", "festive", "casual"),
  "budgetMin": number or null,
  "budgetMax": number or null,
  "colorFamily": string or null,
  "style": string or null (e.g. "traditional", "fusion", "contemporary"),
  "size": string or null,
  "urgency": string or null (e.g. "needed within 2 weeks"),
  "orderType": "retail" | "bulk" | "unknown",
  "estimatedQuantity": number or null,
  "companyName": string or null,
  "gstNumber": string or null,
  "customerSeemsStuck": boolean,
  "customerRequestedHuman": boolean
}`;

  const response = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 500,
    system,
    messages: [
      ...conversationHistory,
      { role: 'user', content: 'Extract the requirements as JSON per the schema.' },
    ],
  });

  return extractJson(response.content[0].text);
}

/**
 * Generates the AI's next reply in the sales conversation - product
 * recommendations, objection handling, follow-ups, or bulk order steps -
 * fully in the brand's voice.
 */
async function generateSalesReply({ conversationHistory, requirements, matchedProducts, businessRules }) {
  const system = `You are the AI sales assistant for KATYALS Couture, a luxury Indian ethnic wear brand.
Voice: warm, knowledgeable, never pushy, speaks like a top-tier boutique consultant. Use Hindi/English mix
(Hinglish) naturally if the customer is writing that way, otherwise plain English.

Rules:
- If orderType is "bulk": you must collect companyName and gstNumber before sending a checkout link.
  Minimum ${businessRules.BULK_MIN_PIECES_PER_DESIGN} pieces per design. Apply a flat ${businessRules.BULK_DISCOUNT_PERCENT}% discount on total billing once minimums are met.
- If orderType is "retail": negotiate and close at any budget, no approval needed.
- Never invent products - only recommend from the matchedProducts list provided.
- If matchedProducts is empty, ask a clarifying question to narrow the search instead of guessing.
- Keep replies short (2-4 sentences), like a real WhatsApp conversation, not an essay.
- Do not mention that you are an AI unless directly asked.`;

  const productContext = matchedProducts.length
    ? `Matched products:\n${matchedProducts.map((p) => `- ${p.title} | ₹${p.price} | ${p.productUrl}`).join('\n')}`
    : 'No products matched the current requirements.';

  const response = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 400,
    system,
    messages: [
      ...conversationHistory,
      {
        role: 'user',
        content: `[Internal context - do not repeat verbatim]\nExtracted requirements: ${JSON.stringify(requirements)}\n${productContext}\n\nGenerate the next reply to the customer.`,
      },
    ],
  });

  return response.content[0].text.trim();
}

/**
 * Runs once per Shopify product sync. Looks at title/description/price and
 * generates the attribute tags the matching engine needs, since Shopify
 * itself has no concept of "occasion" or "style".
 */
async function tagProductAttributes({ title, description, price, imageUrl, existingTags }) {
  const system = `You tag Indian ethnic wear products for a luxury brand's catalog. Respond with ONLY JSON, no markdown:
{
  "occasion": string (e.g. "wedding", "reception", "festive", "casual", "sangeet"),
  "colorFamily": string (e.g. "red", "maroon", "pastel", "gold", "multicolor"),
  "style": string ("traditional" | "fusion" | "contemporary"),
  "priceBand": string ("entry" | "mid" | "premium" | "ultra-luxury"),
  "wholesaleEligible": boolean
}`;

  const response = await anthropic.messages.create({
    model: MODEL,
    max_tokens: 200,
    system,
    messages: [
      {
        role: 'user',
        content: `Title: ${title}\nDescription: ${(description || '').replace(/<[^>]+>/g, '').slice(0, 500)}\nPrice: ₹${price}\nExisting tags: ${existingTags || 'none'}`,
      },
    ],
  });

  return extractJson(response.content[0].text);
}

module.exports = { extractRequirements, generateSalesReply, tagProductAttributes };
