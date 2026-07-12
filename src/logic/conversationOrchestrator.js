const airtable = require('../services/airtable');
const { extractRequirements, generateSalesReply } = require('../services/claude');
const { createCheckoutLink } = require('../services/shopify');
const { shouldEscalate } = require('./escalation');
const { checkBulkReadiness, calculateBulkPricing } = require('./bulkOrder');
const { BUSINESS_RULES, LEAD_STAGE, ORDER_TYPE } = require('../config/constants');

/**
 * The single entry point every channel webhook calls with an inbound message.
 * This is the "AI sales conversation" box from the architecture diagram -
 * it runs requirement extraction -> escalation check -> product matching ->
 * bulk logic -> reply generation, in that order, on every customer message.
 */
async function handleIncomingMessage({ channel, externalId, name, text, sendReply, sendImage }) {
  const lead = await airtable.findOrCreateLead({ channel, externalId, name });
  await airtable.logMessage({ leadId: lead.id, direction: 'inbound', channel, text });

  const history = await airtable.getConversationHistory(lead.id);
  const requirements = await extractRequirements(history);

  // ---- Escalation check (stuck / explicit human request ONLY) ----
  const failedMatchCount = lead.fields.FailedMatchCount || 0;
  const hoursSinceLastReply = 0; // real-time inbound message, so this is always fresh here
  const escalationResult = shouldEscalate({ requirements, failedMatchCount, hoursSinceLastReply });

  if (escalationResult.escalate) {
    await airtable.updateLead(lead.id, {
      Stage: LEAD_STAGE.ESCALATED,
      EscalationReason: escalationResult.reason,
    });
    const handoffMsg =
      "I'm connecting you with one of our stylists who'll take great care of you from here - they'll be with you shortly!";
    await sendReply(handoffMsg);
    await airtable.logMessage({ leadId: lead.id, direction: 'outbound', channel, text: handoffMsg });
    // TODO: trigger internal notification (Slack/WhatsApp) to the human closer here
    return;
  }

  // ---- Product matching ----
  const matchedProducts = await airtable.searchProducts({
    occasion: requirements.occasion,
    colorFamily: requirements.colorFamily,
    style: requirements.style,
    minPrice: requirements.budgetMin,
    maxPrice: requirements.budgetMax,
  });

  await airtable.updateLead(lead.id, {
    OrderType: requirements.orderType,
    FailedMatchCount: matchedProducts.length === 0 ? failedMatchCount + 1 : 0,
    Stage: matchedProducts.length ? LEAD_STAGE.PRODUCTS_SHARED : LEAD_STAGE.REQUIREMENT_CAPTURED,
  });

  // ---- Bulk order path ----
  if (requirements.orderType === ORDER_TYPE.BULK) {
    const cart = matchedProducts.slice(0, 3).map((p) => ({
      productId: p.id,
      variantId: p.variantId,
      price: p.price,
      quantity: BUSINESS_RULES.BULK_MIN_PIECES_PER_DESIGN,
    }));
    const readiness = checkBulkReadiness({ requirements, cart });

    if (readiness.ready) {
      const pricing = calculateBulkPricing(cart);
      const checkoutUrl = await createCheckoutLink({
        lineItems: cart.map((c) => ({ variantId: c.variantId, quantity: c.quantity })),
        discountPercent: pricing.discountPercent,
      });
      await airtable.createOrder({
        leadId: lead.id,
        orderType: ORDER_TYPE.BULK,
        lineItems: cart,
        totalBeforeDiscount: pricing.totalBeforeDiscount,
        discountPercent: pricing.discountPercent,
        checkoutUrl,
        companyName: requirements.companyName,
        gstNumber: requirements.gstNumber,
      });
      await airtable.updateLead(lead.id, { Stage: LEAD_STAGE.CHECKOUT_SENT });
    }
    // If not ready, generateSalesReply below will naturally ask for the missing fields
    // since it receives requirements + business rules as context.
  }

  // ---- Generate and send the AI's reply ----
  const reply = await generateSalesReply({
    conversationHistory: history,
    requirements,
    matchedProducts,
    businessRules: BUSINESS_RULES,
  });

  await sendReply(reply);
  await airtable.logMessage({ leadId: lead.id, direction: 'outbound', channel, text: reply });

  if (matchedProducts.length && sendImage) {
    for (const product of matchedProducts.slice(0, 3)) {
      await sendImage(product.imageUrl, `${product.title} - ₹${product.price}`);
    }
  }
}

module.exports = { handleIncomingMessage };
