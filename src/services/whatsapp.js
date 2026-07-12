const axios = require('axios');

const client = axios.create({
  baseURL: `https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}`,
  headers: {
    Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
    'Content-Type': 'application/json',
  },
});

async function sendWhatsAppMessage(toPhoneNumber, text) {
  return client.post('/messages', {
    messaging_product: 'whatsapp',
    to: toPhoneNumber,
    type: 'text',
    text: { body: text },
  });
}

async function sendWhatsAppImage(toPhoneNumber, imageUrl, caption) {
  return client.post('/messages', {
    messaging_product: 'whatsapp',
    to: toPhoneNumber,
    type: 'image',
    image: { link: imageUrl, caption },
  });
}

/**
 * Parses the raw WhatsApp webhook payload into a simple normalized shape.
 * Returns null for statuses/read-receipts we don't need to act on.
 */
function parseIncomingWebhook(body) {
  try {
    const entry = body.entry?.[0];
    const change = entry?.changes?.[0];
    const value = change?.value;
    const message = value?.messages?.[0];
    if (!message) return null;

    return {
      externalId: message.from,
      name: value.contacts?.[0]?.profile?.name || 'WhatsApp customer',
      text: message.text?.body || '',
      messageType: message.type,
    };
  } catch (err) {
    return null;
  }
}

module.exports = { sendWhatsAppMessage, sendWhatsAppImage, parseIncomingWebhook };
