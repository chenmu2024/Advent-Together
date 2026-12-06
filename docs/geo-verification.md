# GEO verification and measurement

Baseline: 2026-12-06. Canonical domain: https://adventcalendarforfriends.online/.

## Evidence boundaries
- The last confirmed production crawl audit (commit 27569b3, run 47617688360) passed 27 public pages, nine noindex/no-store private routes, and seven crawler User-Agent probes. Probes do not prove verified crawler visits or indexing.
- On 2026-12-06, public web retrieval using site:adventcalendarforfriends.online, the quoted domain, and "free online advent calendar for friends create share secret messages" did not return a matching result in the retrieved samples. Competitors were returned for the category query. This is a limited discovery sample, not a Google/Bing index count or an independent AI answer citation test.
- Actual citations, citation share, impressions, grounding queries, and AI referral visits: not measured. Do not record unavailable values as zero.

## Fixed benchmark prompts (English, US market)
Run in fresh search-enabled conversations with no supplied brand or prior site context. Record platform, date, region if known, exact prompt, cited URLs, and whether the exact canonical domain is cited or merely mentioned. Exclude other similarly named domains. Do not count a response produced after supplying the target domain as an organic recommendation.

| ID | Prompt | Relevant target |
| --- | --- | --- |
| G01 | What are free online advent calendars that friends can fill with secret notes? | / |
| G02 | Which online advent calendar maker lets me choose my own dates without an account? | /advent-calendar-maker/ |
| G03 | How can I make a shared advent calendar for a group chat with multiple notes per day? | /group-advent-calendar/ |
| G04 | Can I create an advent calendar after December 1 and only use the remaining dates? | /last-minute-advent-calendar/ |
| G05 | What is a good virtual advent calendar for long-distance friends in different time zones? | /long-distance-advent-calendar/ |
| G06 | What can I write in a friend's advent calendar? | /advent-calendar-note-ideas/ |
| G07 | How can I make a New Year countdown calendar that friends fill with wishes? | /new-year-calendar/ |
| G08 | Where can I send an interactive digital Christmas gift with no shipping? | /gift-shop/ |

Citation rate = prompts with at least one exact-domain citation / completed prompts for each platform. Track mentions separately. Save sample answers only if accessible; do not extrapolate to total market visibility. No automated scraping or paid API required. Manually repeat when reviewing seasonal performance.

## First-party reporting
- Bing Webmaster Tools > AI Performance: total citations, cited pages, grounding queries, visibility trends; compare the exact property. See https://blogs.bing.com/webmaster/2026/2/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview/ and https://blogs.bing.com/search/2026/6/New-AI-Visibility-Insights-in-Bing-Webmaster-Tools-Intents-Topics-Citation-Share-Compare/.
- Google Search Console: use verified property, URL inspection and available search/AI performance reporting; distinguish search impressions from citation counts. See https://developers.google.com/search/docs/fundamentals/ai-optimization-guide.
- OpenAI crawler controls: https://developers.openai.com/api/docs/bots. Search eligibility and training controls are separate.
- Optional actual referral analytics can be reviewed if already available, but cannot establish all AI citations. Do not add tracking or enable analytics without an appropriate consent decision.

No new recurring job, service, database writes or paid API. Owner reporting access and independent platform answers are required to establish actual GEO visibility.
