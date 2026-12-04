import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {estimateNewInput} from '../apps/web/lib/estimate-document.ts';

const doc={title:'Snow Clearing Estimate',services:['Snow Clearing'],lines:[{description:'Driveway and walks, per visit',cents:7000}],conditions:'• Starts at 2 inches.',paymentTerms:'Zelle or cash.',validDays:30};
const base={organization:crypto.randomUUID(),key:'k'.repeat(24),serviceId:crypto.randomUUID(),minutes:30,send:true,document:doc};
const client={name:'Pat Sample',phone:'815-555-0100',email:'',street:'1 Test St',city:'DeKalb',state:'IL',postalCode:'60115'};

test('new client needs name, a phone or email, and a full address; no dates anywhere',()=>{
 assert.ok(estimateNewInput.safeParse({...base,client}).success);
 assert.equal(estimateNewInput.safeParse({...base,client:{...client,phone:''}}).success,false,'phone or email required');
 assert.equal(estimateNewInput.safeParse({...base,client:{...client,postalCode:'601'}}).success,false,'5-digit ZIP');
 assert.equal(estimateNewInput.safeParse({...base}).success,false,'a client is required');
 assert.equal(estimateNewInput.safeParse({...base,client,appointment:'2026-12-05'}).success,false,'no scheduling fields');
});
test('existing client needs only the pick; every line needs a price',()=>{
 assert.ok(estimateNewInput.safeParse({...base,customerId:crypto.randomUUID()}).success);
 assert.ok(estimateNewInput.safeParse({...base,customerId:crypto.randomUUID(),client:{email:'pat@example.com'}}).success,'can add a missing email');
 assert.equal(estimateNewInput.safeParse({...base,customerId:crypto.randomUUID(),document:{...doc,lines:[{description:'Mow',cents:null}]}}).success,false);
});
test('estimate sheet is one screen: client, services, total, folded terms, save or send',()=>{
 const ui=readFileSync(new URL('../apps/web/app/new-estimate.tsx',import.meta.url),'utf8');
 for(const text of ['+ New client','+ Add service','Total','Title, terms and payment','Send estimate','Save'])assert.ok(ui.includes(text),text);
 assert.doesNotMatch(ui,/type="date"|type="time"|datetime-local/,'no date or time fields');
});
test('an estimate from a request starts with its client and priced menu items; prices stay editable',()=>{
 const ui=readFileSync(new URL('../apps/web/app/new-estimate.tsx',import.meta.url),'utf8');
 assert.match(ui,/fromRequest/);assert.match(ui,/<input type="text" value=\{l\.price\} inputMode="decimal"/,'every line has an editable price');
 const flow=readFileSync(new URL('../apps/web/app/service-workflow.tsx',import.meta.url),'utf8');
 assert.match(flow,/>Create estimate<\/button>/);assert.doesNotMatch(flow,/<EstimateDetails /,'old estimate fields are gone from the request');
 assert.ok(estimateNewInput.safeParse({...base,serviceId:undefined,requestId:crypto.randomUUID(),revision:3}).success,'request estimate needs no service id');
 assert.equal(estimateNewInput.safeParse({...base,serviceId:undefined,requestId:crypto.randomUUID()}).success,false,'needs the request revision');
});
