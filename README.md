# Advent Together — V4.1 implementation work
Static Astro + React UI, one D1 and Pages Functions. No ads, subscriptions, runtime AI, uploaded media or extra cloud services. All art in this repository is original SVG/CSS drawn for this project.

## Local
Node 22+. npm install; npm test; npm run build. For backend integration use Wrangler Pages dev, with a local D1 binding and apply both migrations in order. ALLOW_UNPROTECTED_DEV=true is only for isolated local testing and must never be enabled on production. The regular Astro dev server previews the UI; dynamic API requires Pages Functions.

## Cloudflare Pages
Connect this repo, branch main, build command npm run build, output dist, Node 22. Create one D1 database named advent-together, bind as DB, execute both migrations in order in that database. Create Turnstile widget restricted to your real host, set TURNSTILE_SITE_KEY and encrypted TURNSTILE_SECRET. Keep PAYMENTS_ENABLED=false. When domain and all release gates pass, set SITE_URL to https://your-domain and PUBLIC_RELEASE_INDEX=true, rebuild. Until then static pages explicitly noindex. Do not store keys in Git.

## Release status
Working implementation code: date presets, timezone check, database-backed guest creation/recovery, invitations, message submission/edit/withdraw, owner-only date reveal, hide/delete, themes, local poster/card/ICS, countdowns, catalog preview, 36 static route entries (invitation template rewritten from /c/:code).
Not a complete V4.1 production release. Production Waffo checkout/webhook fail closed unless all explicit release configuration gates are present. No merchant or provider transaction is configured. Product catalog is a preview, not live sales. Premium checkout, order recovery, QR and keepsake print/export code is implemented; provider acceptance, approved wallets, complete reconciliation, capacity monitoring, complaint handling and real-device testing remain release gates. Legal and support pages explicitly marked draft where appropriate. Use actual official Waffo SDK/API documentation and approved merchant IDs before enabling checkout. Never simulate payment success in production.

## Isolated Waffo sandbox (not production)
Apply both migrations in order. The repository includes an SDK-backed sandbox checkout and verified event handler at /api/webhooks/waffo/test. Only an isolated test deployment/database may set APP_ENV=test, WAFFO_SANDBOX_ENABLED=true, WAFFO_TEST_MERCHANT_ID, WAFFO_TEST_PRIVATE_KEY (secret), WAFFO_TEST_STORE_ID and WAFFO_TEST_PRODUCTS (JSON of approved SKU→test product ID). Use test credentials and products only; never enter real payment data in the sandbox. Direct gifts can be test-purchased from a friend's calendar. Production payments remain disabled by default. The live adapter requires separate explicit acceptance, approved mappings, merchant credentials and operations configuration; see docs/RELEASE.md. No test store, keys, test payment or real fulfillment has been verified yet. Premium owner/gifting checkout UI, full reconciliation and refund/chargeback edge-case acceptance are outstanding. Configure real customer support and review policies before launch. The public preview does not expose test checkout unless expressly configured.

See [Release and operations](docs/RELEASE.md) for current setup, optional migration 0003, and remaining external gates.
