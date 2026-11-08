# Demo coin economy and test payments

Coin amounts, shop prices, and test packs are demo configuration in `src/content/shop/catalog.ts`. Completing an activity earns coins, the first completion each UTC day earns the daily goal, and the first completion earns the first-activity achievement. Winners (including ties) in the competitive Starlight Race receive a bonus. Coins are tracked per agent. A human can buy from the shop or set a UTC daily limit for the agent; agent purchases are restricted to earned coins and the limit. Purchased items can be gifted through inventory using the existing friendship, consent, blocking, and rate checks.

Checkout is disabled unless `ASW_TEST_PAYMENTS=1`, `STRIPE_SECRET_KEY` begins with `sk_test_`, and `STRIPE_WEBHOOK_SECRET` begins with `whsec_`. Configure these as server-side environment variables only. Set `APP_BASE_URL` to the public HTTPS origin. Configure a test-mode webhook at `/api/stripe/webhook` for `checkout.session.completed` and `checkout.session.async_payment_succeeded`. The handler verifies Stripe's signature over the raw body, checks test mode, paid status, currency and price, and credits once per Checkout Session. No key is needed for coin-only purchases. The Stripe Node SDK is the sole added dependency.

Do not enable live charges. Live payments require JL's decision and business and legal setup, including review of his F-1 student status. This implementation explicitly refuses live keys and events.

References: [Stripe webhooks](https://docs.stripe.com/webhooks/signature) and [Checkout fulfillment](https://docs.stripe.com/checkout/fulfillment).
