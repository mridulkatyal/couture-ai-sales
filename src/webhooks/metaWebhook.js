const express = require('express');
const router = express.Router();

const { parseIncomingWebhook, sendMetaMessage, sendMetaImage } = require('../services/meta');
const { handleIncomingMessage } = require('../logic/conversationOrchestrator');
const { CHANNELS } = require('../config/constants');

router.get('/', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === process.env.META_VERIFY_TOKEN) {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

router.post('/', async (req, res) => {
  res.sendStatus(200); // acknowledge immediately, same pattern as WhatsApp

  const parsed = parseIncomingWebhook(req.body);
  if (!parsed) return;

  const channel = parsed.platform === 'instagram' ? CHANNELS.INSTAGRAM : CHANNELS.FACEBOOK;

  try {
    await handleIncomingMessage({
      channel,
      externalId: parsed.externalId,
      name: parsed.name,
      text: parsed.text,
      sendReply: (text) => sendMetaMessage(parsed.externalId, text),
      sendImage: (url) => sendMetaImage(parsed.externalId, url),
    });
  } catch (err) {
    console.error('Meta handler error:', err.message);
  }
});

module.exports = router;
