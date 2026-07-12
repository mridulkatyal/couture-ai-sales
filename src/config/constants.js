require('dotenv').config();

module.exports = {
  BUSINESS_RULES: {
    BULK_MIN_PIECES_PER_DESIGN: parseInt(process.env.BULK_MIN_PIECES_PER_DESIGN || '2', 10),
    BULK_DISCOUNT_PERCENT: parseInt(process.env.BULK_DISCOUNT_PERCENT || '20', 10),
    STUCK_AFTER_FAILED_MATCHES: parseInt(process.env.STUCK_AFTER_FAILED_MATCHES || '2', 10),
    STUCK_AFTER_NO_REPLY_HOURS: parseInt(process.env.STUCK_AFTER_NO_REPLY_HOURS || '24', 10),
  },

  // Any conversation whose orderType is BULK must collect these before a checkout link is sent
  BULK_REQUIRED_FIELDS: ['companyName', 'gstNumber'],

  CHANNELS: {
    WHATSAPP: 'whatsapp',
    INSTAGRAM: 'instagram',
    FACEBOOK: 'facebook',
    STORE: 'store', // manual staff-logged entries, Phase 2
  },

  LEAD_STAGE: {
    NEW: 'new',
    REQUIREMENT_CAPTURED: 'requirement_captured',
    PRODUCTS_SHARED: 'products_shared',
    NEGOTIATING: 'negotiating',
    BULK_DETAILS_PENDING: 'bulk_details_pending',
    CHECKOUT_SENT: 'checkout_sent',
    CONVERTED: 'converted',
    ESCALATED: 'escalated',
    COLD: 'cold',
  },

  ORDER_TYPE: {
    RETAIL: 'retail',
    BULK: 'bulk',
    UNKNOWN: 'unknown',
  },
};
