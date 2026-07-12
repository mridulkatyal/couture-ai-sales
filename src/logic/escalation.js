const { BUSINESS_RULES, LEAD_STAGE } = require('../config/constants');

/**
 * Per the agreed logic: budget size and bulk order status do NOT trigger
 * escalation - the AI closes both retail and bulk deals on its own.
 * The ONLY escalation triggers are a stuck/confused customer or an
 * explicit request to speak to a human.
 */
function shouldEscalate({ requirements, failedMatchCount, hoursSinceLastReply }) {
  if (requirements.customerRequestedHuman) {
    return { escalate: true, reason: 'customer_requested_human' };
  }

  if (requirements.customerSeemsStuck) {
    return { escalate: true, reason: 'customer_stuck' };
  }

  if (failedMatchCount >= BUSINESS_RULES.STUCK_AFTER_FAILED_MATCHES) {
    return { escalate: true, reason: 'no_matching_products_repeatedly' };
  }

  if (hoursSinceLastReply >= BUSINESS_RULES.STUCK_AFTER_NO_REPLY_HOURS) {
    // Not a true "escalation" in the human-handoff sense - this is a
    // re-engagement follow-up trigger, handled separately in followUp.js
    return { escalate: false, reason: 'needs_followup' };
  }

  return { escalate: false, reason: null };
}

module.exports = { shouldEscalate };
