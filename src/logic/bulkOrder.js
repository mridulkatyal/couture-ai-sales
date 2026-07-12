const { BUSINESS_RULES, BULK_REQUIRED_FIELDS } = require('../config/constants');

/**
 * Checks whether a bulk order has everything needed before a checkout link
 * can be generated: company name, GST number, and the minimum piece count
 * per design being met.
 */
function checkBulkReadiness({ requirements, cart }) {
  const missingFields = BULK_REQUIRED_FIELDS.filter((f) => !requirements[f]);

  const designCounts = {}; // { designId: totalQuantity }
  for (const item of cart) {
    designCounts[item.productId] = (designCounts[item.productId] || 0) + item.quantity;
  }
  const belowMinimum = Object.entries(designCounts)
    .filter(([, qty]) => qty < BUSINESS_RULES.BULK_MIN_PIECES_PER_DESIGN)
    .map(([productId]) => productId);

  return {
    ready: missingFields.length === 0 && belowMinimum.length === 0 && cart.length > 0,
    missingFields,
    belowMinimumDesigns: belowMinimum,
    minPiecesRequired: BUSINESS_RULES.BULK_MIN_PIECES_PER_DESIGN,
  };
}

/**
 * Applies the flat bulk discount once the order is ready for checkout.
 */
function calculateBulkPricing(cart) {
  const totalBeforeDiscount = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const discountPercent = BUSINESS_RULES.BULK_DISCOUNT_PERCENT;
  const discountAmount = (totalBeforeDiscount * discountPercent) / 100;
  const totalAfterDiscount = totalBeforeDiscount - discountAmount;

  return { totalBeforeDiscount, discountPercent, discountAmount, totalAfterDiscount };
}

module.exports = { checkBulkReadiness, calculateBulkPricing };
