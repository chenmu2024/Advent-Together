import fs from 'node:fs';import {spawnSync} from 'node:child_process';import assert from 'node:assert/strict';
import {PRIMARY_SITE as origin} from '../shared/site.mjs';
const expected=process.env.GITHUB_SHA;
assert.match(expected||'',/^[0-9a-f]{40}$/);
fs.mkdirSync('performance-artifacts',{recursive:true});
async function marker(){
 const r=await fetch(origin+'/release.json?commit='+expected,{signal:AbortSignal.timeout(12000),headers:{'Cache-Control':'no-cache'}});
 assert.equal(r.status,200,'Deployment marker HTTP status');
 const data=await r.json();assert.equal(data.commit,expected,'Production commit');assert.equal(data.indexable,true);
 assert.match(r.headers.get('cache-control')||'',/no-store/i);
 return data.commit;
}
let deployed=false,last='not fetched';
for(let i=0;i<24;i++){try{await marker();deployed=true;break}catch(e){last=e.message}if(i<23)await new Promise(r=>setTimeout(r,15000))}
assert.ok(deployed,'Expected production commit '+expected+'; '+last);
console.log('AUDIT COMMIT '+expected);
const results=[];
// Three fresh Lighthouse navigations for the high-variance homepage. Other routes retain one sample.
for(const [name,path] of [['home','/'],['home-repeat-2','/'],['home-repeat-3','/'],['gift-shop','/gift-shop/'],['demo','/demo/']]){
 await marker();
 const r=spawnSync('npx',['--yes','lighthouse@12.8.2',origin+path,'--quiet','--chrome-flags=--headless --no-sandbox','--output=json','--output-path=performance-artifacts/'+name+'.json'],{stdio:'inherit',timeout:120000});assert.equal(r.status,0,'Lighthouse '+name);
 await marker(); // Reject reports spanning a superseding deployment.
 const j=JSON.parse(fs.readFileSync('performance-artifacts/'+name+'.json','utf8'));assert.ok(!j.runtimeError,name+' runtime error');
 const result={name,commit:expected,performance:Math.round(j.categories.performance.score*100),accessibility:Math.round(j.categories.accessibility.score*100),seo:Math.round(j.categories.seo.score*100),lcpMs:Math.round(j.audits['largest-contentful-paint'].numericValue),cls:j.audits['cumulative-layout-shift'].numericValue,tbtMs:Math.round(j.audits['total-blocking-time'].numericValue)};results.push(result);console.log('LAB '+JSON.stringify(result));
 for(const ref of j.categories.accessibility.auditRefs){const audit=j.audits[ref.id];if(ref.weight>0&&audit&&typeof audit.score==='number'&&audit.score<1)console.log('ACCESSIBILITY '+JSON.stringify({page:name,id:ref.id,score:audit.score,title:audit.title,nodes:(audit.details?.items||[]).slice(0,8).map(item=>item.node?.selector||item.node?.snippet||'not available')}))}
 for(const id of ['long-tasks','bootup-time','mainthread-work-breakdown','total-byte-weight','unused-javascript']){
  const a=j.audits[id];if(!a)continue;
  const items=(a.details?.items||[]).map(i=>({url:i.url,group:i.group||i.groupLabel,duration:i.duration,total:i.total,scripting:i.scripting,scriptParseCompile:i.scriptParseCompile,startTime:i.startTime,totalBytes:i.totalBytes,wastedBytes:i.wastedBytes})).sort((a,b)=>(b.duration||b.total||b.wastedBytes||b.totalBytes||0)-(a.duration||a.total||a.wastedBytes||a.totalBytes||0)).slice(0,8);
  console.log('PERFORMANCE_DETAIL '+JSON.stringify({page:name,id,displayValue:a.displayValue,numericValue:a.numericValue,items}));
 }
}
const homeRuns=results.filter(x=>x.name==='home'||x.name.startsWith('home-repeat-'));assert.equal(homeRuns.length,3);
const median=values=>[...values].sort((a,b)=>a-b)[1];
const homeSummary={commit:expected,samples:homeRuns.map(x=>({name:x.name,performance:x.performance,lcpMs:x.lcpMs,tbtMs:x.tbtMs,cls:x.cls})),medianPerformance:median(homeRuns.map(x=>x.performance)),worstPerformance:Math.min(...homeRuns.map(x=>x.performance)),bestPerformance:Math.max(...homeRuns.map(x=>x.performance)),medianLcpMs:median(homeRuns.map(x=>x.lcpMs)),medianTbtMs:median(homeRuns.map(x=>x.tbtMs)),worstTbtMs:Math.max(...homeRuns.map(x=>x.tbtMs)),allAccess100:homeRuns.every(x=>x.accessibility===100),allSeo100:homeRuns.every(x=>x.seo===100)};
console.log('HOME_LAB_AGGREGATE '+JSON.stringify(homeSummary));if(homeSummary.medianPerformance<90)console.warn('Homepage median lab performance below 90; inspect all samples and task breakdowns before changing UI.');
fs.writeFileSync('performance-artifacts/home-aggregate.json',JSON.stringify(homeSummary,null,2));
fs.writeFileSync('performance-artifacts/summary.json',JSON.stringify(results,null,2));console.log('Lab metrics only; independent metric medians are not one navigation, not CrUX field data or real-device INP.');
