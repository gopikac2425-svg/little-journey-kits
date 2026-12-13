# Little Packets — Little Packets and Schoolwear storefront

This project uses Stripe-hosted Checkout so card details are collected by Stripe, not by your HTML page. The Stripe test-mode payment flow has been successfully tested. This does not by itself confirm that live payments or the complete order-fulfilment process are production-ready.

## Run locally

Requirements: Node.js 20+

1. Extract the project folder.
2. Run `npm install`.
3. Copy `.env.example` to `.env`.
4. Put your Stripe TEST secret key in `STRIPE_SECRET_KEY` (never put secret keys in HTML or share them in chat).
5. For local test checkout, set `PUBLIC_SITE_URL` to an HTTPS tunnel URL pointing to your local server, or deploy a staging copy first. The backend intentionally refuses checkout without an HTTPS public URL.
6. Run `npm start` and open the deployed/tunnel URL. The local app listens on port 4242 by default.

## Stripe webhook

Create a webhook endpoint at `https://YOUR-DOMAIN/api/stripe-webhook` and subscribe to `checkout.session.completed`. Copy its signing secret into `STRIPE_WEBHOOK_SECRET`. During local development, Stripe CLI can forward events to `localhost:4242/api/stripe-webhook`.

The webhook verifies Stripe's signature and logs confirmed paid sessions. It does NOT yet persist orders to a database or dispatch them to a supplier. Add a database and a reliable, idempotent fulfilment queue before launch. Never treat the browser success page alone as proof of payment.

## Before going live

- Replace illustrative product names/prices with verified products and real costs. Update `CATALOG` in `server.js` and the matching products in `public/index.html`.
- Set real shipping charges or include them in prices. Current checkout collects a UK shipping address but does not add a shipping fee.
- Add database persistence for orders, stock handling, order emails, refund handling, and supplier fulfilment integration.
- Add and test privacy notice, returns policy, contact details, delivery times, product safety documentation, and tax records.
- Test with Stripe test keys and test card `4242 4242 4242 4242`, any future expiry, any CVC, before switching to live keys.
- Deploy only to HTTPS. Set `PUBLIC_SITE_URL` to the exact production origin. Keep `.env` private and never commit it to source control.

## Current scope / limitations

- Secure Stripe-hosted Checkout session creation with server-side product prices.
- Checkout success/cancel return handling and session status check.
- Webhook signature verification for `checkout.session.completed`.
- No database, customer order dashboard, automated supplier dispatch, shipping price calculation, tax calculation, or automated email yet.
- Demo product prices and names are placeholders, not supplier quotes or confirmation of product safety/availability.


## Storefront structure

- Parent brand: Little Packets.
- Collection 1: Little Journey Kits (existing activity-kit products).
- Collection 2: Kids’ School Uniform (currently a coming-soon collection).
- The existing basket and Stripe checkout remain connected to the activity-kit catalogue. Do not enable uniform add-to-basket until real products, variants, prices, stock, and matching server-side catalogue entries are confirmed.


## ABC supplier catalogue import

The supplied `abc-dropship-products.csv` has been imported into `data/supplier-products.json` (624 rows). A copy of the adjusted import sheet is included at `data/abc-dropship-products-little-packets-pricing.csv`. The source `Our price (GBP)` is retained in the import CSV; the storefront price is calculated as supplier price + GBP 0.50 per unit and stored in integer pence for Stripe. Original main image and extra image URLs are retained. The public catalogue is served by `GET /api/products`; checkout prices are validated server-side.

The source CSV contains duplicate and blank supplier SKUs, so each row has a unique internal product ID (`abc-0001` etc.). The supplier SKU is retained separately where present.

This import adds products to the storefront and Stripe checkout catalogue only. It does not establish an ABC Imports dropshipping agreement, synchronise supplier stock, submit orders to the supplier, calculate delivery charges, or automate returns/tracking. Confirm supplier terms and test product image availability before enabling live sales.


## Supplier catalogue collections

The imported ABC supplier catalogue is organised into three storefront collections: **Activity & Play**, **School & Uniform Kits**, and **Little Lifestyle & Gifts**. Collection assignment is stored in `data/supplier-products.json` and the pricing CSV. The storefront supports collection filters and search. Review product descriptions and supplier details before launch.
