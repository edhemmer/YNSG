import test from 'node:test';
import assert from 'node:assert/strict';
import {estimateTitle,uniqueServices,defaultConditions,defaultPaymentTerms,estimateDocumentSchema,estimateSendInput} from '../apps/web/lib/estimate-document.ts';
import {estimateMessage,estimateLinkToken,estimateLinkUrl,estimateApprovedMessage,estimateDeclinedMessage} from '../apps/web/lib/estimate-message.ts';
import {customerLines,calculateEstimate,type EstimateLine} from '../apps/web/lib/estimate-math.ts';

test('one service titles the estimate by name; two or more make a Multi-Service Estimate',()=>{
 assert.equal(estimateTitle(['Snow clearing']),'Snow Clearing Estimate');
 assert.equal(estimateTitle(['mulch']),'Mulch Estimate');
 assert.equal(estimateTitle(['Snow clearing','snow removal']),'Snow Clearing Estimate','old name collapses into Snow Clearing');
 assert.equal(estimateTitle(['Snow clearing','Lawn care']),'Multi-Service Estimate');
 assert.deepEqual(uniqueServices(['Lawn care','lawn care','  ','Grab bar installation']),['Lawn Care','Grab Bar Installation']);
});

test('default conditions follow the services and the owner decisions on snow and payment',()=>{
 const snow=defaultConditions(['Snow Clearing'],false);
 assert.match(snow,/2 inches or more/);assert.match(snow,/per visit/);assert.doesNotMatch(snow,/two-hour minimum/);
 assert.match(defaultConditions(['Small home jobs'],true),/two-hour minimum/);
 assert.match(defaultConditions(['Junk Removal'],false),/disposal fees are included/i);
 assert.match(defaultPaymentTerms,/Zelle and cash/);assert.match(defaultPaymentTerms,/coming soon/);assert.match(defaultPaymentTerms,/final and non-refundable/);assert.match(defaultPaymentTerms,/credit cards only/);
 assert.doesNotMatch(snow+defaultPaymentTerms,/guarantee[ds]? (the|your|our) work|warranty|fully insured/i);
});

test('document contract rejects markup, mixed pricing and oversize input',()=>{
 const ok={title:'Snow Clearing Estimate',services:['Snow Clearing'],lines:[{description:'Driveway and walks, per visit',cents:7000}],conditions:'• Starts at 2 inches.',paymentTerms:'Zelle or cash.',validDays:30};
 assert.ok(estimateDocumentSchema.safeParse(ok).success);
 assert.equal(estimateDocumentSchema.safeParse({...ok,title:'<script>'}).success,false);
 assert.equal(estimateDocumentSchema.safeParse({...ok,lines:[...ok.lines,{description:'Salt',cents:null}]}).success,false);
 assert.equal(estimateDocumentSchema.safeParse({...ok,validDays:400}).success,false);
 assert.equal(estimateSendInput.safeParse({organization:crypto.randomUUID(),key:'k'.repeat(20),document:ok}).success,false,'needs a quote or a publish step');
 assert.ok(estimateSendInput.safeParse({organization:crypto.randomUUID(),key:'k'.repeat(20),document:ok,quote:crypto.randomUUID(),version:1}).success);
});

test('customer line prices show only when they add up to the total',()=>{
 const lines:EstimateLine[]=[{key:'a',description:'Driveway and walks',method:'price',minutes:60,price:'70.00'},{key:'b',description:'Fix gate latch',method:'hours',minutes:30,price:''}];
 const calc=calculateEstimate(lines,7000,1,120,true)!;
 const shown=customerLines(lines,calc,1,false,120);
 assert.equal(shown.reduce((s,l)=>s+(l.cents??0),0),calc.totalCents);
 assert.ok(shown.some(l=>/Visit minimum/.test(l.description)));
 assert.ok(customerLines(lines,calc,1,true,120).every(l=>l.cents===null),'owner override hides line prices');
 assert.ok(customerLines(lines,calc,2,false,120).every(l=>l.cents===null),'crew pricing hides line prices');
});

test('estimate email is branded, escaped, and carries the private approval link in the fragment',()=>{
 const key=Buffer.alloc(32,7).toString('base64'),token=estimateLinkToken('org','outbox',key);
 assert.match(token,/^[A-Za-z0-9_-]{43}$/);assert.notEqual(token,estimateLinkToken('org','outbox-2',key));
 const url=estimateLinkUrl('https://app.example.invalid',token);
 assert.equal(url,'https://app.example.invalid/estimate#token='+token);
 const m=estimateMessage({company:'Synthetic Co',recipient:'a@example.invalid',name:'Pat <b>Doe</b>',address:'1 Test St, DeKalb',title:'Multi-Service Estimate',services:['Snow Clearing','Lawn Care'],
  lines:[{description:'Driveway',cents:7000},{description:'Mow',cents:4000}],totalCents:11000,conditions:'• One',paymentTerms:'Zelle or cash.',validUntil:'2026-12-31T12:00:00Z',number:'ABC123-1',url});
 assert.equal(m.subject,'Multi-Service Estimate from Synthetic Co');
 assert.match(m.html,/Snow Clearing · Lawn Care/);assert.match(m.html,/\$110\.00/);assert.match(m.html,/>Accept estimate</);assert.match(m.html,/class="mail-button" href="[^"]*#token=[^"]*&amp;action=accept"/);assert.match(m.html,/class="mail-text-link" href="[^"]*&amp;action=decline"[^>]*>Decline this estimate</);
 assert.ok(m.html.indexOf('Accept estimate')<m.html.indexOf('Decline this estimate'));assert.match(m.body,/Accept your estimate: .*action=accept/);assert.match(m.body,/Decline it here: .*action=decline/);
 assert.doesNotMatch(m.html,/<b>Doe<\/b>/);assert.match(m.body,/Estimate total: \$110\.00/);
 const single=estimateMessage({company:'Synthetic Co',recipient:'a@example.invalid',name:'Pat',address:'',title:'Snow Clearing Estimate',services:['Snow Clearing'],lines:[{description:'Driveway',cents:null}],totalCents:7000,conditions:'',paymentTerms:'',validUntil:'2026-12-31T12:00:00Z',number:'X-1',url});
 assert.doesNotMatch(single.html,/ · Lawn/);assert.doesNotMatch(single.html,/>Conditions</);
 const owner=estimateApprovedMessage({company:'Synthetic Co',to:'owner@example.invalid',name:'Pat',address:'1 Test St',title:'Snow Clearing Estimate',totalCents:7000,signer:'Pat Doe',ownerUrl:'https://app.example.invalid/owner?request=x'});
 assert.equal(owner.subject,'Estimate approved: Pat');assert.match(owner.body,/Typed name: Pat Doe/);
 const landlord=estimateMessage({company:'Synthetic Co',recipient:'l@example.invalid',name:'Pat Landlord',address:'1 Rental St, DeKalb, IL',mailingAddress:'9 Owner Ct, St. Charles, IL 60174',title:'Lawn Care Estimate',services:['Lawn Care'],lines:[{description:'Mow',cents:8500}],totalCents:8500,conditions:'',paymentTerms:'',validUntil:'2026-12-31T12:00:00Z',number:'L-1',url});
 assert.match(landlord.html,/>Mail to</);assert.match(landlord.html,/9 Owner Ct, St\. Charles, IL 60174/);assert.match(landlord.html,/Service location/);assert.ok(landlord.html.indexOf('9 Owner Ct')<landlord.html.indexOf('1 Rental St'));
 assert.match(landlord.body,/Prepared for Pat Landlord, 9 Owner Ct/);assert.match(landlord.body,/Service location: 1 Rental St/);
 assert.doesNotMatch(single.html,/Service location/);
 const declined=estimateDeclinedMessage({company:'Synthetic Co',to:'owner@example.invalid',name:'Pat',address:'1 Test St',title:'Lawn Care Estimate',totalCents:8500,reason:'Went with <someone> else',ownerUrl:'https://app.example.invalid/owner?request=x'});
 assert.equal(declined.subject,'Estimate declined: Pat');assert.match(declined.body,/Their note: Went with <someone> else/);assert.match(declined.html,/Went with &lt;someone&gt; else/);assert.doesNotMatch(declined.html,/Best Regards/);
});
