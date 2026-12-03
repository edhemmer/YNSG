import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ownerRequestNextStep,isSnowRequest} from '../apps/web/lib/service-workflow.ts';

const id='10000000-0000-4000-8000-000000000001';
const request=(service='Help around the home')=>({id,status:'submitted',revision:1,created_at:'2026-12-03T12:00:00Z',original_submission:{name:'Synthetic Neighbor',services:[{service,task:''}]},appointments:[]}) as any;
const quote=(status:string)=>({id:'q1',request_id:id,status,current_version:1,quote_versions:[{version:1,scope:'Work',labor_cents:9000,duration_minutes:120}]}) as any;
const job={id:'j1',quote_id:'q1',approved_version:1,status:'approved',revision:1} as any;

test('a new request asks for an estimate, never an appointment',()=>{
 const next=ownerRequestNextStep(request(),[],[],[]);
 assert.equal(next.title,'Send the estimate');assert.notEqual(next.action,'schedule');assert.equal(next.label,'Create estimate');
});
test('a sent estimate waits on the customer instead of scheduling',()=>{
 const next=ownerRequestNextStep(request(),[quote('sent')],[],[]);
 assert.equal(next.title,'Waiting on estimate approval');assert.notEqual(next.action,'schedule');
});
test('an approved estimate is what opens scheduling',()=>{
 const next=ownerRequestNextStep(request(),[quote('accepted')],[job],[]);
 assert.equal(next.action,'schedule');assert.equal(next.label,'Schedule it');
});
test('approved snow clearing goes on call with no appointment',()=>{
 const snow=request('Snow clearing');assert.ok(isSnowRequest(snow));assert.ok(!isSnowRequest(request()));
 const next=ownerRequestNextStep(snow,[quote('accepted')],[job],[]);
 assert.equal(next.title,'On call for snow');assert.notEqual(next.action,'schedule');
});
test('owner screens lead with the estimate, and New job is gone from the launcher',()=>{
 const today=readFileSync(new URL('../apps/web/app/command-center.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(today,/Review & schedule/);assert.match(today,/Create estimate/);
 const workspace=readFileSync(new URL('../apps/web/app/workspace.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(workspace,/<OwnerRequestEntry/);assert.match(workspace,/New estimate/);
 const plan=readFileSync(new URL('../apps/web/app/service-workflow.tsx',import.meta.url),'utf8');
 assert.match(plan,/Schedule this after the customer approves the estimate/);
});
