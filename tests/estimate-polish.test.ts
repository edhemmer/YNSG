import test from 'node:test';
import assert from 'node:assert/strict';
import {workName,linesFromRequest} from '../apps/web/lib/estimate-from-request.ts';
import {tidyCity,tidyState,defaultConditions,validDaysFor} from '../apps/web/lib/estimate-document.ts';

test('placeholder request note becomes the work, not "estimate requested"',()=>{
 assert.equal(workName('Snow clearing estimate requested'),'Snow clearing, per visit');
 assert.equal(workName('Lawn care estimate requested'),'Lawn care');
 assert.equal(workName('Junk removal estimate requested: old couch in garage'),'Junk removal — old couch in garage');
 assert.equal(workName('Replace kitchen faucet'),'Replace kitchen faucet');
 const lines=linesFromRequest([{service:'Snow clearing',task:'Snow clearing estimate requested'}]);
 assert.ok(lines.every(l=>!/estimate requested/i.test(l.description)));
});

test('city and state are tidied for the customer estimate',()=>{
 assert.equal(tidyCity('dekalb'),'DeKalb');
 assert.equal(tidyCity('SYCAMORE'),'Sycamore');
 assert.equal(tidyCity('st. charles'),'St. Charles');
 assert.equal(tidyCity('McHenry'),'McHenry');
 assert.equal(tidyState('il'),'IL');
});

test('snow conditions keep every term in shorter wording',()=>{
 const c=defaultConditions(['Snow clearing'],false);
 for(const term of ['2 inches','per visit','5 inches','drifted or packed','talk with you about the price','Salt and ice melt are not included','arrival times vary','mark driveway edges'])assert.ok(c.includes(term),term);
});

test('snow estimates are good for the season, others for 30 days',()=>{
 assert.equal(validDaysFor(['Snow Clearing'],new Date(2026,11,3)),148);
 assert.equal(validDaysFor(['Snow Clearing'],new Date(2026,9,1)),180);
 assert.equal(validDaysFor(['Lawn Care'],new Date(2026,11,3)),30);
 assert.ok(defaultConditions(['Snow clearing'],false).includes('whole snow season'));
});
