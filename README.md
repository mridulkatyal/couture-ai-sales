# KATYALS Couture — AI Sales System

This system automatically handles sales conversations on **WhatsApp, Instagram, and Facebook**,
matches customers to products from your Shopify catalog, and closes both retail and bulk/wholesale
orders on its own. It only hands off to a human when a customer is genuinely stuck or asks for one.

You do not need to know how to code to run this. You need to do a **one-time setup** (below),
and after that it runs by itself in the background — you just check the Airtable dashboard whenever
you want to see what's happening.

---

## What you're setting up (one-time, ~half a day with help)

There are 4 things to connect. You can do this yourself following the steps below, or hand this
whole document to a freelance developer — it's a few hours of work for someone technical.

1. **Airtable** — this is your dashboard. Free to start.
2. **Shopify Admin API access** — lets the system read your catalog and create checkout links.
3. **WhatsApp Business API** (via Meta) — lets the AI talk to customers on WhatsApp.
4. **Meta App for Instagram + Facebook** — lets the AI talk to customers on IG/FB DMs.
5. **Anthropic API key** — this is the "brain" (Claude) that understands customers and writes replies.

---

## Step 1 — Set up Airtable (your dashboard)

1. Go to airtable.com and create a free account (if you don't have one).
2. Create a new **Base** called "Couture AI Sales".
3. Inside it, create 4 tables with these exact names and columns:

**Leads**
`Channel` (text), `ExternalId` (text), `Name` (text), `Stage` (text), `OrderType` (text),
`FailedMatchCount` (number), `EscalationReason` (text), `CreatedAt` (text), `LastActivityAt` (text)

**Conversations**
`LeadId` (link to Leads), `Direction` (text), `Channel` (text), `Text` (long text),
`Meta` (long text), `Timestamp` (text)

**Products**
`ShopifyProductId` (text), `Title` (text), `Price` (number), `ImageUrl` (text), `ProductUrl` (text),
`ShopifyVariantId` (text), `InStock` (checkbox), `Occasion` (text), `ColorFamily` (text),
`Style` (text), `PriceBand` (text), `WholesaleEligible` (checkbox)

**Orders**
`LeadId` (link to Leads), `OrderType` (text), `LineItemsJson` (long text),
`TotalBeforeDiscount` (number), `DiscountPercent` (number), `CheckoutUrl` (text),
`CompanyName` (text), `GSTNumber` (text), `Status` (text), `CreatedAt` (text)

4. Get your API key: click your profile icon → **Developer Hub** → **Create new token** →
   give it read/write access to this base → copy the token (starts with `pat...`).
5. Get your Base ID: open the base, click **Help → API documentation** — the Base ID
   (starts with `app...`) is shown at the top.

---

## Step 2 — Connect Shopify

1. In your Shopify admin: **Settings → Apps and sales channels → Develop apps**.
2. Create an app called "Couture AI Sales".
3. Under **Configuration**, give it these Admin API scopes: `read_products`, `write_price_rules`,
   `write_discounts`.
4. Click **Install app**, then copy the **Admin API access token** (starts with `shpat_...`).
5. Under the same app, go to **Webhooks** (or Shopify Admin → Settings → Notifications → Webhooks)
   and add a webhook: Event = `Product creation` and `Product update`, pointing to:
   `https://YOUR-DEPLOYED-URL/webhooks/shopify/products`
   (you'll get this URL in Step 5 once it's deployed — come back and add this after).

---

## Step 3 — Connect WhatsApp Business API

1. Go to developers.facebook.com and create a **Meta Business app** (type: Business).
2. Add the **WhatsApp** product to the app.
3. You'll get a **Phone Number ID** and a temporary **Access Token** — for permanent use,
   generate a **System User token** under Business Settings (this doesn't expire).
4. Set the webhook callback URL to: `https://YOUR-DEPLOYED-URL/webhooks/whatsapp`
   Verify token: use whatever you set as `WHATSAPP_VERIFY_TOKEN` in your `.env` file.
5. Subscribe the webhook to the `messages` field.

This step requires your business to verify a phone number and go through Meta's business
verification — it can take a few days the first time. WhatsApp support can help if it stalls.

---

## Step 4 — Connect Instagram + Facebook

1. In the same Meta app from Step 3, add the **Messenger** product.
2. Connect your Facebook Page (and link your Instagram Business account to that Page, if not
   already linked — this is done in Instagram's own settings under "linked accounts").
3. Generate a **Page Access Token**.
4. Set the webhook callback URL to: `https://YOUR-DEPLOYED-URL/webhooks/meta`
   Verify token: use whatever you set as `META_VERIFY_TOKEN`.
5. Subscribe to `messages` for both Facebook and Instagram.

---

## Step 5 — Deploy the system (make it run 24/7)

We'll use **Render** (render.com) — free to start, no server management needed.

1. Create a Render account, connect it to the GitHub repo containing this code
   (upload this folder to a new GitHub repo first, or ask your developer to do this).
2. Click **New → Web Service**, select the repo.
3. Build command: `npm install` — Start command: `npm start`
4. Under **Environment**, add every variable listed in `.env.example` with your real values
   (API keys, tokens, store domain, etc).
5. Click **Deploy**. Once live, Render gives you a URL like `https://couture-ai-sales.onrender.com`
   — this is the `YOUR-DEPLOYED-URL` referenced in Steps 2–4 above. Go back and paste it into
   each webhook setting.

---

## Step 6 — Add your Anthropic (Claude) API key

Go to console.anthropic.com, create an API key, and add it as `ANTHROPIC_API_KEY` in Render's
environment variables (same place as Step 5.4).

---

## How you use it day-to-day

- **You don't open or run anything.** It works in the background 24/7.
- **Check the Airtable "Leads" table** anytime to see every conversation, its stage, and order type.
- **Check "Orders"** to see checkout links sent, including bulk orders with the GST/company
  name captured and the 20% discount applied automatically.
- **Escalations**: when a customer is stuck or asks for a human, their lead's `Stage` becomes
  `escalated` with a reason. (Next step, if you want it: we can wire this to also ping you or
  your team directly on WhatsApp/Slack the moment it happens, instead of only appearing in Airtable.)

## Business rules currently set (change anytime in Render's environment variables)

- Bulk minimum: **2 pieces per design**
- Bulk discount: **flat 20% on total billing**
- Escalates to a human only if: customer explicitly asks for one, seems stuck/confused,
  or the AI fails to find matching products twice in a row
- Payment: AI sends a **Shopify checkout link** (pre-loaded with the right items and
  discount code for bulk orders) — customer pays directly on your existing Shopify checkout

## What's NOT built yet (future phases)

- In-store capture (staff-logged requirements) — you decided to hold this for Phase 2
- Voice/calling channel — same India-first voice provider evaluation as the Estate project
  (Bolna AI, Ringg AI) would apply here too if you want AI-handled calls later
- Direct Slack/WhatsApp ping to you on escalation (currently just updates Airtable)
