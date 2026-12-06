import test from 'node:test';
import assert from 'node:assert/strict';
import {makeDb} from './db-fixture.mjs';
import {operations} from '../shared/operations.mjs';
const secret='a'.repeat(48);
test('funnel is authenticated, read-only, aggregate and environment-scoped',async()=>{
 const {db}=makeDb(),env={APP_ENV:'prod',OPS_SECRET:secret};
 const invoke=(token)=>operations({db,env,path:'ops/funnel',request:new Request('https://example.com/api/ops/funnel',{headers:token?{Authorization:'Bearer '+token}:{}})});
 assert.equal((await invoke()).status,404);
 const r=await invoke(secret);assert.equal(r.status,200);const x=await r.json();assert.equal(x.windowDays,7);assert.equal(x.counts.checkout_orders,0);assert.equal(x.counts.calendars_created,0);assert.equal(x.optional.enabled,false);assert.deepEqual(x.optional.events,[]);
 assert.match(x.definition,/not unique people/);assert.equal(x.giftStats.length,12);assert.ok(x.giftStats.every(g=>g.selected===null&&g.verifiedPaid===0));
});

test('SKU counters deduplicate and separate verified orders; missing optional schema fails closed',async()=>{const {db,sql}=makeDb(),env={APP_ENV:'prod',OPS_SECRET:secret,METRICS_ENABLED:'true'}, {recordMetric,metricsSchema}=await import('../shared/operations.mjs');const hash=async v=>v;const event={event:'gift_selected',source:'GIFT01',key:'b'.repeat(48)};assert.equal(await metricsSchema(db),true);assert.equal(await recordMetric(db,env,event,hash),true);await recordMetric(db,env,event,hash);await recordMetric(db,env,{...event,source:'GIFT02'},hash);await recordMetric(db,env,{...event,event:'gift_previewed'},hash);assert.equal(await recordMetric(db,env,{...event,source:'private text'},hash),false);const request=new Request('https://example.com/api/ops/funnel',{headers:{Authorization:'Bearer '+secret}});const r=await operations({db,env,path:'ops/funnel',request});const x=await r.json();assert.equal(x.giftStats[0].selected,1);assert.equal(x.giftStats[0].previewed,1);assert.equal(x.giftStats[1].selected,1);assert.equal(x.giftStats[0].verifiedPaid,0);sql.exec('DROP TABLE metric_events');assert.equal(await metricsSchema(db),false);assert.equal(await recordMetric(db,env,event,hash),false);const y=await (await operations({db,env,path:'ops/funnel',request})).json();assert.equal(y.giftStats[0].selected,null)});

test('optional statistics retention runs when collection is disabled',async()=>{const {db,sql}=makeDb();sql.prepare("INSERT INTO metric_events(event_type,event_key,day,source) VALUES('gift_selected','expired','2020-01-01','GIFT01')").run();const r=await operations({db,env:{APP_ENV:'prod',OPS_SECRET:secret,METRICS_ENABLED:'false'},path:'ops/cleanup',request:new Request('https://example.com/api/ops/cleanup',{method:'POST',headers:{Authorization:'Bearer '+secret}})});assert.equal(r.status,200);assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM metric_events').get().n,0)});
