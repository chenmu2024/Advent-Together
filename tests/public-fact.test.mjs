import test from 'node:test';
import assert from 'node:assert/strict';
import {containsPublicFact} from '../scripts/lib/public-fact.mjs';
const email='contact@adventcalendarforfriends.online';
const encode=(s,key=0x7b)=>Buffer.from([key,...Buffer.from(s).map(n=>n^key)]).toString('hex');
test('public fact verification accepts exact text or valid edge-encoded matching email',()=>{
 assert.equal(containsPublicFact('<dd>'+email+'</dd>',email),true);
 assert.equal(containsPublicFact('<a data-cfemail="'+encode(email)+'">[email protected]</a>',email),true);
 assert.equal(containsPublicFact("<span data-cfemail='"+encode(email).toUpperCase()+"'>[email protected]</span>",email),true);
});
test('public fact verification rejects absent, malformed or different email and unrelated encoded facts',()=>{
 for(const h of ['<a>[email protected]</a>','<span data-cfemail="7b0">protected</span>','<span data-cfemail="zz">protected</span>','<span data-cfemail="'+encode('wrong@example.com')+'">protected</span>'])assert.equal(containsPublicFact(h,email),false);
 assert.equal(containsPublicFact('<span data-cfemail="'+encode('fictional data')+'">protected</span>','fictional data'),false);
 assert.equal(containsPublicFact('<dd>fictional data</dd>','fictional data'),true);
});
