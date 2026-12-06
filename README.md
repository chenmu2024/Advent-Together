# Advent Calendar for Friends — production V4.1

Official site: https://adventcalendarforfriends.online/
Support: contact@adventcalendarforfriends.online

Static Astro with a native creator and React for interactive calendar/gift views, Cloudflare Pages Functions and one production D1. No ads, subscriptions, runtime AI, uploads or additional paid infrastructure. Original local SVG/CSS artwork.

## Current production status (2026-12-06)
- Public release is indexable; 27 public sitemap pages and 36 route templates, with private routes excluded.
- Core calendars and classic messages are free. No interactive CAPTCHA; same-origin JSON, bounded requests and server-side rate limits protect writes.
- Waffo Pancake production sales are enabled for 18 approved one-time products. The verified $1.99 Golden Star live purchase, delivery and full refund are recorded in docs/RELEASE.md. This is not evidence of bank settlement or live acceptance of every payment method.
- Three Magic Stars products remain disabled pending explicit provider approval.
- Preview/sandbox has separate credentials and isolated test D1. Production keys must not be used there.
- Real device, verified crawler/IP, account capacity and payout/dispute checks remain external operational tasks.

## Local development
Node 22+. Run `npm install`, `npm test`, `npm run build`. The repository currently has no committed dependency lockfile; do not switch to npm ci until an actual generated and reviewed lockfile is present. For backend integration use Wrangler Pages dev with a local D1 and apply the migrations in numeric order. Never use production customer records in local tests.

## Deployment and operations
The existing Cloudflare Pages project uses main, build command `npm run build`, output dist, Node 22, and existing D1 binding DB. Do not create another production database. Apply additive migrations to the existing database only after reviewing schema/backup; do not reinitialize it. The primary domain and production index defaults are in shared/site.mjs. Never commit secrets. Use the current production settings in wrangler.toml and encrypted Cloudflare secrets; do not follow obsolete disabled-payment instructions from early development.

Use [current operations guide](docs/OPERATIONS-CURRENT.md) for incident switches, external acceptance and environment separation. [Release history](docs/RELEASE.md) contains chronological evidence, not a replacement for current settings. [SEO audit](docs/SEO-AUDIT.md) records search configuration and remaining dashboard checks.
