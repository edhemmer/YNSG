import test from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';import {JSDOM} from 'jsdom';
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:'https://example.invalid/owner'});for(const key of ['window','document','HTMLElement','HTMLInputElement','HTMLTextAreaElement','HTMLSelectElement','Event','MouseEvent','FormData','sessionStorage','localStorage'])globalThis[key]=dom.window[key];Object.defineProperty(globalThis,'navigator',{value:dom.window.navigator,configurable:true});window.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});window.scrollTo=()=>{};window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};window.HTMLDialogElement.prototype.close=function(){this.open=false;};globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const require=createRequire(new URL('../apps/web/package.json',import.meta.url)),React=require('react');globalThis.React=React;const {act}=React,{createRoot}=require('react-dom/client');const {default:Workspace}=await import('../apps/web/app/workspace.tsx');const node=document.querySelector('#root');const tick=()=>new Promise(r=>setImmediate(r));
async function click(label){await act(async()=>{const b=[...node.querySelectorAll('button')].find(b=>b.textContent===label);assert.ok(b,label);b.click();await tick();});}
test('owner fallback exposes a native browser form without credential fetch handlers',async()=>{
 const calls=[];globalThis.fetch=async(path,init)=>{calls.push({path,body:init?.body});return Response.json({error:'Sign in to continue.'},{status:401});};
 const root=createRoot(node);try{
  await act(async()=>{root.render(React.createElement(Workspace,{configured:true,initialEmail:'test@example.invalid'}));for(let n=0;n<5;n++)await tick();});
  const form=node.querySelector('form[aria-label="Password sign in"]');assert.ok(form);assert.equal(form.getAttribute('method'),'post');assert.equal(form.getAttribute('action'),'/auth/access');
  const password=node.querySelector('input[autocomplete="current-password"]');assert.equal(password.type,'password');assert.equal(password.name,'password');
  password.value='synthetic-native-entry';await click('Show password');assert.equal(password.type,'text');assert.equal(password.value,'synthetic-native-entry');await click('Hide password');assert.equal(password.value,'synthetic-native-entry');
  assert.equal(node.querySelector('a[href="/sign-in?mode=reset"]').textContent,'Forgot password');assert.equal(calls.some(x=>x.body&&['password','send','recover'].includes(JSON.parse(x.body).action)),false);
 }finally{await act(async()=>root.unmount());}
});
test('canceling sign-out preserves the session and explicit confirmation sends one logout',async()=>{
 let logout=0;globalThis.fetch=async(path,init)=>{if(init?.body&&JSON.parse(init.body).action==='logout'){logout++;return Response.json({ok:true});}return Response.json({email:'test@example.invalid',memberships:[]});};window.confirm=()=>false;const root=createRoot(node);try{
 await act(async()=>{root.render(React.createElement(Workspace,{configured:true}));for(let n=0;n<5;n++)await tick();});
 const out=node.querySelector('button[aria-label="Sign out"]');assert.ok(out);await act(async()=>{out.click();await tick();});assert.equal(logout,0);assert.ok(node.querySelector('button[aria-label="Sign out"]'));
 window.confirm=()=>true;await act(async()=>{out.click();for(let n=0;n<3;n++)await tick();});assert.equal(logout,1);assert.ok(node.textContent.includes('Owner sign in'));
 }finally{await act(async()=>root.unmount());}
});

test('returning owner reaches inbox, full request and branded decline without repeated sign-in or sending',async()=>{
 const org='a933d657-14d3-46b6-85e6-21d973e4ed97',id='50000000-0000-4000-8000-000000000001';
 const request={id,customer_id:null,status:'submitted',revision:1,created_at:'2026-10-19T12:00:00Z',appointments:[],original_submission:{name:'Synthetic Neighbor',email:'synthetic@example.invalid',phone:'202-555-0148',street:'100 Example Street',city:'DeKalb',description:'Synthetic full note for incident recovery verification.',services:[{service:'Home tasks',task:'Furniture assembly'}]}};
 const data={brand:null,company:{id:org,display_name:'Your Neighborhood Service Guy',timezone:'America/Chicago',status:'active'},requests:[request],customers:[],quotes:[],jobs:[],invoices:[],invoiceAdmin:{},outbox:[],appointments:[],schedulingPreferences:[],pagination:{page:0,hasMore:false,appointmentFrom:'2026-10-19'}};
 const inbox={requests:[request],quotes:[],jobs:[],invoices:[],preferences:[],total:1,needsReview:1,page:0,hasMore:false,checkedAt:'2026-10-19T12:00:00Z'};
 let signed=true;const writes=[];globalThis.fetch=async(path,init)=>{
  if(init?.method==='POST'){const action=JSON.parse(init.body);writes.push({path,action});if(action.action==='password'){signed=true;return Response.json({ok:true});}return Response.json({error:'No business writes allowed in this test'},{status:403});}
  if(path==='/api/session')return signed?Response.json({email:'owner@example.invalid',memberships:[{organization_id:org,role:'owner'}]}):Response.json({error:'Sign in to continue.'},{status:401});
  if(path.startsWith('/api/workspace?'))return Response.json(data);
  if(path.startsWith('/api/request-inbox?'))return Response.json(inbox);
  return Response.json({error:'Synthetic optional provider unavailable'},{status:503});
 };
 window.history.replaceState(null,'','/owner?section=Requests');const root=createRoot(node);
 try{
  await act(async()=>{root.render(React.createElement(Workspace,{configured:true,initialEmail:'owner@example.invalid'}));for(let n=0;n<6;n++)await tick();});
  assert.match(node.querySelector('.request-summary-card').textContent,/Synthetic Neighbor/);
  await click('Open');await click('Decline request');const reason=node.querySelector('.decision-form select');await act(async()=>{reason.value='service';reason.dispatchEvent(new Event('change',{bubbles:true}));await tick();});
  assert.match(node.querySelector('.decision-form textarea').value,/outside the services/);assert.match(node.querySelector('.decision-form').textContent,/future project/);assert.match(node.querySelector('.decision-form').textContent,/Approve decline & send message/);
  await act(async()=>{node.querySelector('.request-dialog button[aria-label="Close request"]').click();for(let n=0;n<6;n++)await tick();});assert.equal(node.querySelector('.schedule-review'),null,'Estimate first: no appointment review before approval');assert.match(node.textContent,/Schedule this after the customer approves the estimate/);
  assert.match(node.textContent,/Synthetic full note for incident recovery verification/);
  assert.ok(writes.every(w=>w.path==='/api/session'));assert.deepEqual(writes,[]);
 }finally{await act(async()=>root.unmount());window.history.replaceState(null,'','/owner');}
});
