# Current production operating guide — 2026-12-06

## Source of truth
Primary: https://adventcalendarforfriends.online. Existing Pages project: advent-together-a75. Support: contact@adventcalendarforfriends.online. Production branch: main. Configuration: wrangler.toml and encrypted Cloudflare environment secrets. RELEASE.md is chronological history; older instructions to disable sales describe historical phases, not the current state.

Production: APP_ENV=prod, PAYMENTS_ENABLED=true, WAFFO_LIVE_ACCEPTED=true, CALENDAR_EXTRAS_ENABLED=true, METRICS_ENABLED=true, PAUSE_NEW_ORDERS=false at normal operation. Keep the approved 18 SKU mapping. Three wallet SKU remain disabled. No Turnstile. Verify /api/config and /api/products after deployment. OPS_SECRET and private merchant key remain encrypted; never log or commit them.

## Incident handling
1. For abnormal payment/fulfillment or capacity incident set PAUSE_NEW_ORDERS=true, leaving production credentials and signed webhook processing intact. Verify config shows paymentsEnabled=false. Never disable webhook processing solely to stop new orders.
2. If dynamic capacity or abuse is the problem, also pause new calendars/messages as necessary via PAUSE_NEW_CALENDARS and PAUSE_NEW_MESSAGES; existing reads are intended to stay available while actual quota allows.
3. Review authenticated ops/status, ops/order-review, ops/finance and Waffo transaction records. Paid but unfulfilled, pending without confirmation, refund review, and disputes are different states. Do not infer charge or refund from a browser redirect or age.
4. Check Cloudflare account-wide Workers/Pages requests and D1 read/write/storage usage, including other projects. Application rate limits consume database resources and do not prevent all distributed floods. Establish actual remaining quota before reopening sales; if free quota is exhausted, settlement cannot be guaranteed. No paid upgrade without owner approval.
5. Keep provider retries and existing scheduled checks enabled; alerts must have a human recipient. GitHub scheduling is not real-time. Reconcile verified provider events, then restore traffic only after a clean status and public smoke check. Do not fabricate a success state.

## Domain and search
Add/verify www DNS and TLS in Cloudflare. Use an apex-only redirect for www, preserving path and query. For the old pages.dev origin use exact public route redirects only (27 sitemap entries, including both slash variants where necessary); keep old private invitation, management, recovery and order paths reachable for existing origin-bound sessions. Never redirect private paths blindly. Confirm 301/308, final URL, query retention, old private noindex/no-store, and no redirect loops. Until then legacy host exclusion remains a fallback, not a redirect. Do not claim dashboard rules have been applied from a repository file.
Verify Search Console/Bing ownership, submit sitemap and inspect actual public indexing; verify crawler IP access and AI Crawl Control. User-agent probes and Lighthouse scores do not prove indexation.

## Regression and external acceptance
No additional production charge is needed for routine tests. Existing real GIFT01 payment/refund evidence is in RELEASE.md; sandbox CAL01 and BOOK01 are not independent real transactions. Verify actual payout/fees/disputes from merchant records. Confirm iPhone Safari, Android Chrome, Instagram/TikTok/WhatsApp/Snapchat/Messenger browser flows, native share, poster save, checkout return, recovery, and reduced motion. Browser emulation is not physical device evidence.

Latest baseline (main ae42d9a, 2026-12-06): 63 unit/integration tests, Chromium/WebKit local end-to-end and public crawl audit passed. Production mobile Lighthouse home 97, shop 100, demo 100. Shop accessibility 98 still needs investigation. Legacy public routes: 0 redirects, 27 noindex fallback. Actual account quota and search index coverage not verified. Reference Actions runs 47602410275, 47602410276, 47602410286. 

## Creation retry change
New native form sends a random 192-bit private request key and reuses it only while the same draft remains in memory. The backend derives distinct identifiers for the calendar and initial guest, session, and recovery; it uses a short 15-minute anonymous replay window and checks the original session remains active. Never put request keys in a URL, log, analytics or public response. Existing authenticated guest retries return the same calendar ID. No new D1 migration; older clients without a key retain legacy behavior. A changed draft or a full reload creates a new request key. Do not claim full cross-reload idempotency. Keep recovery codes private. Test duplicate/concurrent requests, ownership, session revocation and deletion before merge.
