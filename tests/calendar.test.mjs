import test from 'node:test';import assert from 'node:assert/strict';import {dayAt,addDays,datesFor,isUnlocked,recommend,midnightUtc,initialMode} from '../shared/calendar.mjs';import {products,gifts,upgrades} from '../shared/catalog.mjs';
test('calendar dates and year boundaries',()=>{assert.equal(addDays('2026-12-31',1),'2027-01-01');assert.deepEqual(datesFor('today','2026-12-05'),{start:'2026-12-05',days:20});assert.deepEqual(datesFor('newyear','2026-12-25'),{start:'2026-12-25',days:8});assert.equal(recommend('2026-12-26'),'newyear');assert.throws(()=>datesFor('custom','2026-12-05','2026-02-30',7));assert.throws(()=>datesFor('custom','2026-12-05','2026-12-05',32))});
test('server time in creator timezone',()=>{const c={start_date:'2026-12-05',days:7,timezone:'America/Los_Angeles'};assert.equal(dayAt(c.timezone,new Date('2026-12-05T07:59:00Z')),'2026-12-04');assert.equal(isUnlocked(c,0,new Date('2026-12-05T07:59:00Z')),false);assert.equal(isUnlocked(c,0,new Date('2026-12-05T08:00:00Z')),true);assert.equal(isUnlocked(c,7,new Date('2026-12-30')),false)});
test('frozen commerce catalog',()=>{assert.equal(products.length,21);assert.equal(gifts.length,12);assert.equal(upgrades.length,6);assert.equal(products.filter(x=>x.disabled).length,3);assert.equal(new Set(products.map(x=>x.sku)).size,21);assert.equal(products.find(x=>x.sku==='PASS01').cents,1299)});

test('ICS instants use creator timezone across DST',()=>{assert.equal(midnightUtc('2026-03-08','America/New_York').toISOString(),'2026-03-08T05:00:00.000Z');assert.equal(midnightUtc('2026-03-09','America/New_York').toISOString(),'2026-03-09T04:00:00.000Z')});

test('seasonal creator presets remain usable across holidays and time zones',()=>{
 for(const [date,preset,mode,start,days] of [
 ['2026-12-24','today','today','2026-12-24',1],
 ['2026-12-25','today','newyear','2026-12-25',8],
 ['2026-12-31','today','newyear','2026-12-31',2],
 ['2027-01-01','today','newyear','2027-01-01',1],
 ['2027-01-01','','newyear','2027-01-01',1],
 ['2027-01-02','today','7','2027-01-02',7],
 ['2027-07-01','today','7','2027-07-01',7],
 ['2027-11-24','today','today','2027-11-24',31],
 ['2027-11-23','today','7','2027-11-23',7],
 ['2026-12-25','custom','custom','2026-12-25',14]
 ]){
  assert.equal(initialMode(date,preset),mode);
  assert.deepEqual(datesFor(mode,date,date,14),{start,days});
 }
 const instant=new Date('2026-12-24T16:00:00Z');
 assert.equal(initialMode(dayAt('Asia/Singapore',instant),'today'),'newyear');
 assert.equal(initialMode(dayAt('America/Los_Angeles',instant),'today'),'today');
 assert.equal(initialMode('2027-01-02','classic'),'classic');
 assert.deepEqual(datesFor('classic','2026-12-25'),{start:'2027-12-01',days:24});
});
