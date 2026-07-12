require('dotenv').config();
const express = require('express');

const whatsappWebhook = require('./src/webhooks/whatsappWebhook');
const metaWebhook = require('./src/webhooks/metaWebhook');
const shopifyWebhook = require('./src/webhooks/shopifyWebhook');

const app = express();

// Shopify webhook needs the raw body for HMAC verification, so it gets its
// own body parser BEFORE the general JSON parser below applies to everything else
app.use(
  '/webhooks/shopify',
  express.json({
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  })
);

app.use(express.json());

app.get('/', (req, res) => {
  res.send('KATYALS Couture AI Sales System - running');
});

app.use('/webhooks/whatsapp', whatsappWebhook);
app.use('/webhooks/meta', metaWebhook); // handles both Instagram and Facebook
app.use('/webhooks/shopify', shopifyWebhook);

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Couture AI Sales System running on port ${PORT}`);
});
