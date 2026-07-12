const express = require('express');
const crypto = require('crypto');
const router = express.Router();

const { syncProductToAirtable } = require('../services/shopify');

function verifyShopifyHmac(req) {
  const hmacHeader = req.get('X-Shopify-Hmac-Sha256');
  const digest = crypto
    .createHmac('sha256', process.env.SHOPIFY_WEBHOOK_SECRET)
    .update(req.rawBody)
    .digest('base64');
  return digest === hmacHeader;
}

// Covers products/create and products/update - both registered to this same endpoint
router.post('/products', async (req, res) => {
  if (!verifyShopifyHmac(req)) return res.sendStatus(401);
  res.sendStatus(200); // acknowledge immediately, sync happens async

  try {
    await syncProductToAirtable(req.body);
  } catch (err) {
    console.error('Shopify product sync error:', err.message);
  }
});

module.exports = router;
