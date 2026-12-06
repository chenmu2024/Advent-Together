import assert from 'node:assert/strict';
import {PRIMARY_SITE} from '../shared/site.mjs';
const expected=process.env.GITHUB_SHA;
assert.match(expected||'',/^[0-9a-f]{40}$/);
const get=(path,options={})=>fetch(PRIMARY_SITE+path,{...options,signal:AbortSignal.timeout(12000),headers:{'Cache-Control':'no-cache','User-Agent':'AdventReleaseCheck/1.0'}});
let ready=false,last='not fetched';
for(let i=0;i<24;i++){
 try{
  const r=await get('/release.json?commit='+expected);
  if(r.ok){const marker=await r.json();last=String(marker.commit);
   if(marker.commit===expected&&marker.indexable===true){
    assert.match(r.headers.get('cache-control')||'',/no-store/i);
    assert.match(r.headers.get('x-robots-tag')||'',/noindex/i);
    ready=true;break;
   }
  }else last='HTTP '+r.status;
 }catch(e){last=e.name}
 if(i<23)await new Promise(r=>setTimeout(r,15000));
}
assert.ok(ready,'Expected production commit '+expected+'; last observed '+last+'. A newer deployment may have superseded this run; verify current main.');
console.log('PASS exact production release '+expected);
const home=await get('/');assert.equal(home.status,200);const html=await home.text();assert.ok(html.includes('data-native-creator'));assert.ok(html.includes('rel="canonical" href="'+PRIMARY_SITE+'/"'));assert.ok(!/noindex/i.test(home.headers.get('x-robots-tag')||''));
const config=await get('/api/config');assert.equal(config.status,200);const c=await config.json();assert.equal(c.humanVerificationRequired,false);assert.equal(c.sandboxEnabled,false);assert.equal(c.devMode,false);console.log('PASS production runtime; payments currently '+(c.paymentsEnabled?'enabled':'disabled')+' (no order created)');
const catalog=await get('/api/products');assert.equal(catalog.status,200);assert.equal((await catalog.json()).products.length,18);
const privatePage=await get('/my-calendars/');assert.equal(privatePage.status,200);assert.match(privatePage.headers.get('cache-control')||'',/no-store/i);assert.match(privatePage.headers.get('x-robots-tag')||'',/noindex/i);
console.log('PASS 18-product catalog and private response protection');
try{const www=await fetch('https://www.adventcalendarforfriends.online/',{redirect:'manual',signal:AbortSignal.timeout(12000)});const correct=[301,308].includes(www.status)&&new URL(www.headers.get('location'),'https://www.adventcalendarforfriends.online/').href===PRIMARY_SITE+'/';console.log('WWW diagnostic: '+(correct?'PASS':'ACTION REQUIRED HTTP '+www.status))}catch(e){console.log('WWW diagnostic: ACTION REQUIRED unreachable ('+e.name+')')}
