# Advent Together — V4.1 implementation work
Static Astro + React UI, one D1 and Pages Functions. No ads, subscriptions, runtime AI, uploaded media or extra cloud services. All art in this repository is original SVG/CSS drawn for this project.

## Local
Node 22+. npm install; npm test; npm run build. For backend integration use Wrangler Pages dev, with a local D1 binding and apply migrations/0001_initial.sql. ALLOW_UNPROTECTED_DEV=true is only for isolated local testing and must never be enabled on production. The regular Astro dev server previews the UI; dynamic API requires Pages Functions.

## Cloudflare Pages
Connect this repo, branch main, build command npm run build, output dist, Node 22. Create one D1 database named advent-together, bind as DB, execute the migration in that database. Create Turnstile widget restricted to your real host, set TURNSTILE_SITE_KEY and encrypted TURNSTILE_SECRET. Keep PAYMENTS_ENABLED=false. When domain and all release gates pass, set SITE_URL to https://your-domain and PUBLIC_RELEASE_INDEX=true, rebuild. Until then static pages explicitly noindex. Do not store keys in Git.

## Release status
Working implementation code: date presets, timezone check, database-backed guest creation/recovery, invitations, message submission/edit/withdraw, owner-only date reveal, hide/delete, themes, local poster/card/ICS, countdowns, catalog preview, 36 static route entries (invitation template rewritten from /c/:code).
Not a complete V4.1 production release. Waffo checkout/webhook fail closed; the merchant is not configured. Product catalog is a preview, not live sales. Premium entitlement fulfillment, wallets, independent purchaser recovery, QR generation, full keepsake export, detailed analytics, capacity monitoring, reconciliation, complaint handling and security/real-device testing remain release gates. Legal and support pages explicitly marked draft where appropriate. Use actual official Waffo SDK/API documentation and approved merchant IDs before enabling checkout. Never simulate payment success in production.
