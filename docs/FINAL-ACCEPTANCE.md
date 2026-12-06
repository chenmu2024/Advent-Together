# Final acceptance ledger — V4.1, 2026-12-06
Scope: 36 route classes, 12 gifts, 18 saleable SKUs; no additional recurring cost. No claims of real device, merchant payout or external indexing verification from local CI. T = targeted automated coverage; S = source/flow inspected, not an independent end-to-end pass; E = external device/platform validation outstanding. Latest fully successful comprehensive run before creator split: [47599518957](https://github.com/chenmu2024/Advent-Together/actions/runs/47599518957); public crawl after split: [47600445012](https://github.com/chenmu2024/Advent-Together/actions/runs/47600445012). Re-run CI on final commit.
| # | Original V4.1 requirement | Evidence | Level |
|---|---|---|---|
| 01 | Classic 24 days | calendar.test.mjs date cases; Creation selector | T |
| 02 | 12 days | calendar.test.mjs preset cases | T |
| 03 | 7 days | calendar.test.mjs preset cases | T |
| 04 | Custom 1–31 | calendar.test.mjs bounds; browser-e2e custom creation | T |
| 05 | New Year | calendar.test.mjs year boundary | T |
| 06 | Couples | Creation relationship preset | S |
| 07 | Family | Creation relationship preset | S |
| 08 | Group | Creation relationship preset | S |
| 09 | Change theme | browser-e2e theme previews; ownership-gated premium themes | T |
| 10 | Creator timezone | calendar.test.mjs server clock and DST | T |
| 11 | Select day | browser-e2e guest note | T |
| 12 | Text up to 500 chars | API validates length; browser-e2e text delivery | T |
| 13 | Anonymous wish | API sender handling and UI | S |
| 14 | Original stickers | composer and letter renderer | S |
| 15 | Letter paper | composer and letter renderer | S |
| 16 | Wrapping | browser-e2e 12 gift scenes | T |
| 17 | Wish inspiration | shared editorial and local composition | T |
| 18 | Default three dates per friend | abuse-protection.test.mjs limits and reservation | T |
| 19 | Multiple friends same date | abuse-protection.test.mjs quotas | T |
| 20 | Edit / withdraw | api.test.mjs guarded edits and expiry | T |
| 21 | Server daily unlock | api.test.mjs; calendar.test.mjs | T |
| 22 | Gift reveal | browser-e2e scenes | T |
| 23 | Envelope animation | HolidayArt / letter rendering | S |
| 24 | Particles | gift scenes and reduced-motion controls | S |
| 25 | Optional muteable licensed audio | original synthesized sound, opt-in; physical speaker not tested | S/E |
| 26 | Open earlier days | server unlock on or after selected date | T |
| 27 | Next surprise timer | NextDoor source; timezone tests | S |
| 28 | Completion celebration | NextDoor completed state | S |
| 29 | Invitation link | browser-e2e actual invitation route | T |
| 30 | Invitation code | calendar-links.test.mjs; guest browser join | T |
| 31 | QR | browser-e2e QR generation; physical scan outstanding | T/E |
| 32 | Instagram Story poster | 9:16 PNG browser download; actual Instagram upload outstanding | T/E |
| 33 | TikTok poster | shared vertical PNG export; actual TikTok upload outstanding | T/E |
| 34 | WhatsApp | browser-e2e destination and invitation only; actual app outstanding | T/E |
| 35 | Facebook | browser-e2e destination and invitation only; actual app outstanding | T/E |
| 36 | Web Share / copy | Share browser fallback source; OS share sheet outstanding | S/E |
| 37 | Create after leaving wish | guest success CTA | S |
| 38 | Return gift | editorial.test.mjs return link; guest CTA | T |
| 39 | My calendars | owner history UI and API | S |
| 40 | Private management | api.test.mjs owner and guest isolation | T |
| 41 | Cross-device recovery | api.test.mjs recovery credential; physical device transfer outstanding | T/E |
| 42 | Hide/delete wish | owner hide; sender may withdraw unopened classic wish; whole calendar deletion; owner per-wish hard deletion not claimed | S |
| 43 | Delete calendar | api.test.mjs atomic delete and scrub | T |
| 44 | PNG memory poster | drawPoster and export UI; 24 gift PNG exports are distinct evidence | S |
| 45 | Free basic PDF/print | print stylesheet and browser print; physical PDF check outstanding | S |
| 46 | Christmas countdown | Countdown and editorial.test.mjs season boundaries | T |
| 47 | New Year countdown | Countdown and editorial.test.mjs season boundaries | T |
| 48 | Local wish composition | editorial.test.mjs | T |
| 49 | Calendar wish inspiration | editorial.test.mjs | T |
| 50 | Christmas greeting card maker | CardMaker source and local export | S |
## Production-only gaps
Account quota, actual Google/Bing indexing and verified crawler logs require owner console access. Legacy public redirects require Cloudflare account bulk redirect list; DNS www requires zone configuration; old private links stay on original origin. Actual payout, tax, fee, FX and net income require settlement statement. Pending orders must be checked against merchant records; never infer a paid or declined state or issue a second refund from age alone. Real iOS/Android, social app, physical QR and print tests remain external. Promotional source artifacts are derived from real demo/test renderings; publishing and editorial backlink acceptance are separate.
