import test from 'node:test';
import assert from 'node:assert/strict';
import {websiteRequest,WebsiteGuardFailure} from '../lib/website-guard.js';
import {saveCrmRequest,IntakeFailure} from '../lib/public-intake.js';
import {deliverRequest} from '../site/request-delivery.js';
const key='11111111-1111-4111-8111-111111111111';
const receipt='abcdef12-3456-4789-8abc-def012345678';
const req={headers:{},socket:{remoteAddress:'127.0.0.1'}};
const data={email:'synthetic@example.invalid',requestKey:key};
const webEnv={CRM_AVAILABILITY_URL:'https://synthetic.vercel.app/api/public-availability',CRM_AVAILABILITY_BYPASS_SECRET:'s'.repeat(32),VERCEL:'0'};
const dbEnv={CRM_ORGANIZATION_ID:'33333333-3333-4333-8333-333333333333',CRM_INTAKE_HASH_KEY:'s'.repeat(32),SUPABASE_URL:'https://synthetic.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'synthetic-only',VERCEL:'0'};
const bad=['-'.repeat(36),'a'.repeat(36),'1111111-11111-1111-1111-111111111111',[receipt],null,undefined,'not-a-receipt'];
test('protected website bridge rejects malformed receipt IDs instead of reporting saved',async()=>{
  for(const id of bad){
    await assert.rejects(websiteRequest(req,data,key,webEnv,async()=>Response.json({ok:true,id})),e=>e instanceof WebsiteGuardFailure&&e.status===503,JSON.stringify(id));
  }
});
test('direct CRM bridge rejects malformed receipt IDs instead of reporting saved',async()=>{
  for(const id of bad){
    await assert.rejects(saveCrmRequest(req,data,key,dbEnv,async()=>Response.json({ok:true,id})),e=>e instanceof IntakeFailure&&e.status===503,JSON.stringify(id));
  }
});
test('both bridges accept a syntactically valid persisted ID distinct from the request key; client reads receipt',async()=>{
 for(const id of [receipt,receipt.toUpperCase()]){
  const expected={ok:true,id,notification:'pending',saved:true};
  const transport=async()=>Response.json({ok:true,id});
  const first=await websiteRequest(req,data,key,webEnv,transport);
  const second=await saveCrmRequest(req,data,key,dbEnv,transport);
  assert.deepEqual(first,expected);assert.deepEqual(second,expected);
  assert.deepEqual(await deliverRequest(data,async()=>Response.json(first)),expected);
 }
});
