import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {estimateMessage,estimateFinalNoteMessage,estimateGoodFor,ESTIMATE_REMINDER_SUBJECT} from '../apps/web/lib/estimate-message.ts';
import {YNSG_EMAIL_IDENTITY} from '../lib/email-layout.js';
import {SERVICE_EMAIL_LABELS} from '../apps/web/lib/customer-email-history-contract.ts';
import {ACTIVE_JOURNEYS} from '../apps/web/lib/marketing-emails.ts';

const url='https://example.invalid/estimate#token='+'a'.repeat(43);
const base={company:'Your Neighborhood Service Guy',recipient:'landlord@example.invalid',name:'Sam Rivera',address:'9 Test St, DeKalb, IL',mailingAddress:null,title:'Lawn Care Estimate',
 services:['Lawn Care'],lines:[{description:'Mow, trim, edge and blow',cents:4000}],totalCents:4000,conditions:'• Visits may move for rain.',paymentTerms:'Zelle or cash.',
 validUntil:'2026-12-26T18:00:00Z',number:'76000-1',url,identity:YNSG_EMAIL_IDENTITY};

test('both reminders use the owner subject and resend the full estimate with accept and decline',()=>{
 assert.equal(ESTIMATE_REMINDER_SUBJECT,'In case you didn’t see your earlier estimate');
 for(const reminder of [1,2] as const){
  const m=estimateMessage({...base,reminder});
  assert.equal(m.subject,ESTIMATE_REMINDER_SUBJECT);
  assert.match(m.html,/Accept estimate/);assert.match(m.html,/Decline this estimate/);
  assert.match(m.html,/Mow, trim, edge and blow/);assert.match(m.html,/\$40\.00/);assert.match(m.html,/December 26, 2026/);
  assert.match(m.body,/action=accept/);assert.match(m.body,/action=decline/);
  assert.doesNotMatch(m.body,/Thank you for the opportunity/,'a reminder does not read like the first email');
 }
 assert.match(estimateMessage({...base,reminder:1}).body,/didn’t get lost in your inbox/);
 assert.match(estimateMessage({...base,reminder:2}).body,/quick follow-up/);
 assert.notEqual(estimateMessage({...base,reminder:1}).body,estimateMessage({...base,reminder:2}).body);
});

test('the first estimate email is unchanged',()=>{
 const m=estimateMessage(base);
 assert.equal(m.subject,'Lawn Care Estimate from Your Neighborhood Service Guy');
 assert.match(m.body,/Thank you for the opportunity to earn your business/);
});

test('final note: questions welcome, how long the estimate is good, and no more reminders',()=>{
 const m=estimateFinalNoteMessage({company:base.company,recipient:base.recipient,name:base.name,title:base.title,services:base.services,totalCents:4000,validDays:14,validUntil:base.validUntil,number:base.number,url,identity:YNSG_EMAIL_IDENTITY});
 assert.equal(m.subject,'Questions about your estimate?');
 assert.match(m.body,/Hi Sam,/);
 assert.match(m.body,/your lawn care estimate, so this is the last note/);
 assert.match(m.body,/any questions.*call 815-680-1775/s);
 assert.match(m.body,/good for 14 days, through December 26, 2026/);
 assert.match(m.html,/Review and accept/);assert.match(m.html,/Let us know here/);
 assert.match(m.body,/action=accept/);assert.match(m.body,/action=decline/);
 assert.doesNotMatch(m.html,/<script|undefined|NaN/);
});

test('snow estimates say the season, not a day count',()=>{
 assert.equal(estimateGoodFor(['Snow Clearing'],139,'April 30, 2027'),'good for the full snow season, through April 30, 2027');
 assert.equal(estimateGoodFor(['Lawn Care'],1,'December 13, 2026'),'good for 1 day, through December 13, 2026');
 const m=estimateFinalNoteMessage({company:base.company,recipient:base.recipient,name:'Pat',title:'Multi-Service Estimate',services:['Snow Clearing','Lawn Care'],totalCents:7000,validDays:139,validUntil:'2027-04-30T17:00:00Z',number:'1-1',url});
 assert.match(m.body,/about your estimate, so/);assert.match(m.body,/full snow season, through April 30, 2027/);
 assert.match(m.body,/reply to this email\. We’re happy/,'without a phone it still says how to reach us');
});

test('customer email history names the reminders; the old marketing follow-up is hidden',()=>{
 assert.equal(SERVICE_EMAIL_LABELS['quote.reminder'],'Estimate reminder');
 assert.equal(SERVICE_EMAIL_LABELS['quote.final_note'],'Estimate final note');
 assert.ok(!(ACTIVE_JOURNEYS as readonly string[]).includes('quote_followup'));
});

test('mail worker handles the reminder kinds with the original link, never a new one',async()=>{
 const src=await readFile(new URL('../apps/web/lib/google-mail.ts',import.meta.url),'utf8');
 assert.match(src,/item\.kind === "quote\.reminder" \|\| item\.kind === "quote\.final_note"/);
 assert.match(src,/estimateLinkToken\(org,item\.payload\.source,key\)/);
 assert.match(src,/rpc\("estimate_reminder_link"/);
});
