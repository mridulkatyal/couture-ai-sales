const axios = require('axios');

const client = axios.create({
  baseURL: 'https://graph.facebook.com/v20.0',
  params: { access_token: process.env.META_PAGE_ACCESS_TOKEN },
});

/**
 * Instagram DMs and Facebook Messenger both go through the Send API on the
 * same Page access token - one function handles both channels.
 */
async function sendMetaMessage(recipientId, text, platform) {
  return client.post('/me/messages', {
    recipient: { id: recipientId },
    message: { text },
    messaging_type: 'RESPONSE',
  });
}

async function sendMetaImage(recipientId, imageUrl) {
  return client.post('/me/messages', {
    recipient: { id: recipientId },
    message: {
      attachment: { type: 'image', payload: { url: imageUrl, is_reusable: true } },
    },
  });
}

/**
 * Parses the raw Meta webhook payload (works for both IG and FB entries)
 * into a normalized shape, tagging which platform it came from.
 */
function parseIncomingWebhook(body) {
  try {
    const entry = body.entry?.[0];
    const messaging = entry?.messaging?.[0];
    if (!messaging?.message?.text) return null;

    const platform = body.object === 'instagram' ? 'instagram' : 'facebook';

    return {
      externalId: messaging.sender.id,
      name: 'Customer', // Name requires an extra profile lookup call - fetched lazily on first contact
      text: messaging.message.text,
      platform,
    };
  } catch (err) {
    return null;
  }
}

module.exports = { sendMetaMessage, sendMetaImage, parseIncomingWebhook };
