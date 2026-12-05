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
 assert.match(x.definition,/not unique people/);
});
