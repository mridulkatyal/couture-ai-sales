const express = require('express');
const router = express.Router();

const { parseIncomingWebhook, sendWhatsAppMessage, sendWhatsAppImage } = require('../services/whatsapp');
const { handleIncomingMessage } = require('../logic/conversationOrchestrator');
const { CHANNELS } = require('../config/constants');

// Meta calls this once when you connect the webhook in the developer dashboard
router.get('/', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

router.post('/', async (req, res) => {
  // Always respond 200 immediately - WhatsApp retries aggressively on non-2xx
  res.sendStatus(200);

  const parsed = parseIncomingWebhook(req.body);
  if (!parsed) return; // status update / read receipt, nothing to act on

  try {
    await handleIncomingMessage({
      channel: CHANNELS.WHATSAPP,
      externalId: parsed.externalId,
      name: parsed.name,
      text: parsed.text,
      sendReply: (text) => sendWhatsAppMessage(parsed.externalId, text),
      sendImage: (url, caption) => sendWhatsAppImage(parsed.externalId, url, caption),
    });
  } catch (err) {
    console.error('WhatsApp handler error:', err.message);
  }
});

module.exports = router;
