# Embedded Checkout integration (staging, not enabled)

The main website uses the existing ticketing application for quotes, reservations, payment, fulfilment, and notifications. It must not create its own payment orders or handle card data. The feature branch is not a deployed checkout.

## Required ticketing API changes

- Extend the existing POST /api/public/checkout handler: accept checkoutMode: "embedded" for the approved test-only demo booking flow. Validate and restrict returnUrl to the staging website and the event's canonical path. Never trust a browser-provided price.
- Preserve existing authoritative ticket and product pricing, atomic ticket holds, idempotency, hold expiry, and metadata used by the payment webhook. Persist the Stripe session ID on the associated booking; a retry of the same request ID and unchanged basket must return the same open session rather than recreating it with a different expiry.
- Create a Stripe Checkout Session in test mode with the embedded UI mode supported by the installed Stripe API/SDK version (embedded or embedded_page); omit hosted success_url/cancel_url, use return_url and redirect_on_completion if_required. Never send a live secret or session.
- On paid orders return JSON: {id: booking UUID, sessionId: cs_test_..., clientSecret: the same session's client_secret, publishableKey: pk_test_..., livemode: false, uiMode: "embedded" or "embedded_page", statusToken: opaque random 32+ character base64url token}. The website rejects a hosted URL in embedded mode. Keep Stripe secrets server-side. The status token must be scoped to the booking and session; store a hash, expire it and rate-limit status requests.
- Add POST /api/public/checkout-status accepting {bookingId, sessionId, statusToken}. Verify all three belong together in the same test booking. Return only {livemode:false, state:"pending"|"confirmed"|"expired"|"failed", reference?: booking reference}. Only report confirmed after the signed Stripe webhook and atomic database confirmation have completed. Do not send personal information.
- Handle 100% discounts/free orders explicitly using the existing no-charge booking path; test before enabling embedded mode. Stripe does not need to collect a card for a free order.
- Verify expired holds, late payments, duplicate Stripe events, inventory, and the booking notification/confirmation emails; the browser's payment completion callback is not evidence of a confirmed booking.
- Register the approved staging payment-method domain in the correct Stripe sandbox and test card/Apple Pay/Google Pay where available. Redirect authentication may be necessary for some payment methods; PayPal availability depends on the Stripe account and method eligibility.

## Deployment gate

Merge the main-site feature branch into staging only after the backend is deployed and confirmed. Set TICKETING_EMBEDDED_CHECKOUT_ENABLED=true **only for staging preview** after test secrets and backend origin are correctly configured. The existing hostname, branch, approved event and Stripe test-mode checks remain mandatory. Leave hilstonpark.com untouched.

Run `node --test tests/embedded-checkout.test.js`. These are mock upstream tests; actual checkout, webhooks, emails and mobile rendering require the updated ticketing backend.
