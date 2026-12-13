const express = require('express');
const Stripe = require('stripe');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 4242;
const stripeKey = process.env.STRIPE_SECRET_KEY;
const stripe = stripeKey ? new Stripe(stripeKey) : null;

// Prices are controlled on the server. Never trust prices sent by the browser.
// The server-side retail prices must match the imported storefront catalogue.
const supplierProducts = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'supplier-products.json'), 'utf8'));
const CATALOG = {
  travel: { name: 'Tiny Traveller Activity Kit', unit_amount: 1999 },
  creative: { name: 'Little Creative Pack', unit_amount: 1499 },
  quiet: { name: 'Quiet-Time Adventure Kit', unit_amount: 2499 },
  bundle: { name: 'The Little Journey Bundle', unit_amount: 2499 },
  ...Object.fromEntries(supplierProducts.map(p => [p.id, { name: p.name, unit_amount: p.unitAmount, sku: p.sku }]))
};

// Stripe requires the raw request body for webhook signature verification.
app.post('/api/stripe-webhook', express.raw({ type: 'application/json' }), (req, res) => {
  if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET) {
    return res.status(503).send('Stripe webhook is not configured.');
  }
  const signature = req.headers['stripe-signature'];
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, signature, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    if (session.payment_status === 'paid') {
      // TODO PRODUCTION: save the paid order to a database and queue supplier fulfilment.
      // Do not rely on the browser success page as proof of payment.
      console.log('PAID CHECKOUT', JSON.stringify({
        sessionId: session.id,
        paymentIntent: session.payment_intent,
        amountTotal: session.amount_total,
        currency: session.currency,
        customerEmail: session.customer_details?.email || null
      }));
    }
  }
  res.json({ received: true });
});

app.use(express.json({ limit: '20kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Supplier catalogue: product details and images come from the supplied CSV.
app.get('/api/products', (_req, res) => res.json(supplierProducts));

app.post('/api/create-checkout-session', async (req, res) => {
  if (!stripe) return res.status(503).json({ error: 'Payments are not configured yet. Add STRIPE_SECRET_KEY to the server environment.' });
  try {
    const incoming = req.body?.items;
    if (!Array.isArray(incoming) || incoming.length < 1 || incoming.length > 100) {
      return res.status(400).json({ error: 'Your basket is empty or invalid.' });
    }
    const quantities = new Map();
    for (const item of incoming) {
      const id = String(item?.id || '');
      const quantity = Number(item?.quantity);
      if (!CATALOG[id] || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
        return res.status(400).json({ error: 'A product or quantity in your basket is invalid.' });
      }
      quantities.set(id, (quantities.get(id) || 0) + quantity);
    }
    const line_items = [...quantities.entries()].map(([id, quantity]) => ({
      quantity,
      price_data: {
        currency: 'gbp',
        unit_amount: CATALOG[id].unit_amount,
        product_data: { name: CATALOG[id].name, metadata: CATALOG[id].sku ? { supplier_sku: CATALOG[id].sku } : {} }
      }
    }));

    // Shipping is intentionally not charged here until the real supplier/postage policy is set.
    // Do not launch with free shipping unless your margin covers it.
    const origin = process.env.PUBLIC_SITE_URL;
    if (!origin || !/^https:\/\//i.test(origin)) {
      return res.status(503).json({ error: 'Set PUBLIC_SITE_URL to your deployed HTTPS website URL before checkout.' });
    }
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items,
      billing_address_collection: 'required',
      shipping_address_collection: { allowed_countries: ['GB'] },
      phone_number_collection: { enabled: true },
      success_url: `${origin}/?payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/?payment=cancelled`,
      allow_promotion_codes: false,
      metadata: { store: 'little-journey-kits' }
    });
    res.json({ url: session.url });
  } catch (err) {
    console.error('Unable to create checkout session:', err.message);
    res.status(500).json({ error: 'Could not start checkout. Please try again later.' });
  }
});

app.get('/api/session-status', async (req, res) => {
  if (!stripe) return res.status(503).json({ error: 'Payments are not configured.' });
  const sessionId = String(req.query.session_id || '');
  if (!sessionId.startsWith('cs_') || sessionId.length > 200) {
    return res.status(400).json({ error: 'Invalid checkout session.' });
  }
  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    res.json({ payment_status: session.payment_status, status: session.status });
  } catch (err) {
    res.status(404).json({ error: 'Checkout session not found.' });
  }
});

app.get('/api/health', (_req, res) => res.json({ ok: true, paymentsConfigured: Boolean(stripe) }));

app.listen(PORT, () => console.log(`Little Journey Kits server running on port ${PORT}`));
