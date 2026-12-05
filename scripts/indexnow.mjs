import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {PRIMARY_SITE} from '../shared/site.mjs';
import {routes} from '../src/lib/routes.mjs';
import {pageUrl} from '../src/lib/seo.mjs';
// Public ownership proof, not a payment/API secret.
const key='945264b2667be40df9867bca8672875e';
const host=new URL(PRIMARY_SITE).hostname,keyLocation=PRIMARY_SITE+'/'+key+'.txt';
const get=url=>fetch(url,{headers:{'User-Agent':'AdventCalendarSiteAudit/1.0','Cache-Control':'no-cache'},signal:AbortSignal.timeout(12000)});
let verified=false;
for(let i=0;i<15;i++){try{const res=await get(keyLocation);if(res.ok&&res.url===keyLocation&&(await res.text()).trim()===key){verified=true;break}}catch{}if(i<14)await delay(10000)}
assert.ok(verified,'Public ownership file not deployed; no URLs submitted.');
const sitemap=await get(PRIMARY_SITE+'/sitemap.xml');assert.equal(sitemap.status,200);
const xml=await sitemap.text(),urlList=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
const expected=routes.filter(r=>r.index).map(r=>pageUrl(PRIMARY_SITE,r.path));
assert.deepEqual([...urlList].sort(),[...expected].sort());
const home=await get(PRIMARY_SITE+'/');assert.equal(home.status,200);assert.ok(!/noindex/i.test(home.headers.get('x-robots-tag')||''));assert.match(await home.text(),/name="robots" content="index,follow(?:,|")/);
const result=await fetch('https://api.indexnow.org/indexnow',{method:'POST',headers:{'Content-Type':'application/json; charset=utf-8'},body:JSON.stringify({host,key,keyLocation,urlList}),signal:AbortSignal.timeout(25000)});
console.log('IndexNow HTTP '+result.status+' for '+urlList.length+' public URLs');
assert.ok([200,202].includes(result.status),'IndexNow rejected the notification: '+result.status);
console.log(result.status===202?'Notification received; ownership verification pending.':'Notification accepted. Neither response guarantees indexing.');
