import assert from 'node:assert/strict';
const origin=(process.env.SITE||'https://adventcalendarforfriends.online').replace(/\/$/,'');
const get=async(path,opts={})=>fetch(origin+path,{...opts,signal:AbortSignal.timeout(15000)});
const config=await get('/api/config');assert.equal(config.status,200);const c=await config.json();assert.equal(c.devMode,false);assert.equal(c.humanVerificationRequired,false);assert.equal(c.abuseProtection,'rate-limits');const home=await get('/');assert.match(await home.text(),/content="index,follow(?:,|")/);const sitemap=await get('/sitemap.xml');assert.match(await sitemap.text(),/<loc>https:\/\/adventcalendarforfriends\.online\//);for(const path of ['/','/demo/','/pricing/','/my-calendar/']){const r=await get(path);assert.equal(r.status,200,path)}
const robot=await get('/robots.txt');assert.equal(robot.status,200);const robotText=await robot.text();assert.ok(robotText.includes('Sitemap: '+origin+'/sitemap.xml'));const privatePage=await get('/my-calendar/');assert.match(await privatePage.text(),/noindex/);
for(const ua of ['Googlebot','bingbot','OAI-SearchBot','Claude-SearchBot','PerplexityBot']){const probe=await get('/',{headers:{'User-Agent':ua}});assert.equal(probe.status,200,ua+' homepage');const h=await probe.text();assert.match(h,/content="index,follow(?:,|")/,ua+' index directives');assert.ok(!/noindex/i.test(probe.headers.get('x-robots-tag')||''),ua+' response header');assert.ok(h.includes('How does an advent calendar with friends work?'),ua+' answer HTML');console.log('Public user-agent probe passed: '+ua)}
const r=await get('/c/'+'a'.repeat(48));assert.equal(r.status,200);assert.match(await r.text(),/data-calendar-shell="true"/);
const missing=await get('/api/calendar/'+'a'.repeat(48));assert.equal(missing.status,404);
if(!process.env.OPS_SECRET){console.log('Public smoke checks passed; authenticated ops checks not configured.');process.exit(0)}
const headers={Authorization:'Bearer '+process.env.OPS_SECRET};
const reconciliation=await get('/api/ops/reconcile',{headers,method:'POST'});assert.equal(reconciliation.status,200);const rec=await reconciliation.json();assert.equal(rec.ok,true);console.log(JSON.stringify(rec));
const status=await get('/api/ops/status',{headers});assert.equal(status.status,200);const data=await status.json();assert.equal(data.ok,true);console.log(JSON.stringify(data));
const cleanup=await get('/api/ops/cleanup',{headers,method:'POST'});assert.equal(cleanup.status,200);assert.equal((await cleanup.json()).ok,true);
if(data.needsReview||rec.needsReview)throw Error('Order, refund, stale checkout or report review required');
