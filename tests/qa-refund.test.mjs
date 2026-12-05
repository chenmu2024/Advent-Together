import test from 'node:test';
import assert from 'node:assert/strict';
import {makeDb} from './db-fixture.mjs';
import {operations} from '../shared/operations.mjs';
import {TEST_ORIGIN} from '../shared/test-environment.mjs';
test('temporary QA refund endpoint is retired even for an authorized operator',async()=>{
 const {db}=makeDb(),secret='a'.repeat(48);
 for(const method of ['GET','POST'])for(const environment of ['test','prod']) {
  const request=new Request(TEST_ORIGIN+'/api/ops/qa-refund',{method,headers:{Authorization:'Bearer '+secret}});
  const response=await operations({db,env:{APP_ENV:environment,OPS_SECRET:secret},request,path:'ops/qa-refund'});
  assert.equal(response.status,404);
 }
});
