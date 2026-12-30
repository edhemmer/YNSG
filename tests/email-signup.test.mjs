import test from 'node:test';
import assert from 'node:assert/strict';
import handler,{signupInput} from '../api/email-signup.js';
import {MarketingFailure} from '../lib/marketing-db.js';
const key='10000000-0000-4000-8000-000000000001';
function call(body,{method='POST',headers={},...deps}={}){
 const calls=[],out={headers:{}};
 const res={setHeader:(k,v)=>{out.headers[k]=v;},status:s=>{out.status=s;return res;},json:v=>{out.body=v;return res;}};
 const req={method,headers:{host:'www.example.test',origin:'https://www.example.test',...headers},body};
 return handler(req,res,{enabled:()=>true,guard:async()=>{calls.push('guard');},capture:async(_,data)=>{calls.push(data);},...deps}).then(()=>({...out,calls}));
}
test('sign-up saves a lower-case email and optional name to the marketing list',async()=>{
 const r=await call({email:' Pat@Example.test ',name:' Pat ',requestKey:key});
 assert.equal(r.status,200);assert.deepEqual(r.calls,['guard',{email:'pat@example.test',name:'Pat',source:'website-signup'}]);
 assert.equal((await call({email:'pat@example.test',name:'',requestKey:key})).calls[1].name,null);
});
test('bad input, bots, other sites and wrong methods never reach the list',async()=>{
 for(const body of [{email:'nope',requestKey:key},{email:'pat@example.test'},{email:'pat@example.test',name:'<b>Pat</b>',requestKey:key},{email:'pat@example.test',name:'x'.repeat(121),requestKey:key}]){const r=await call(body);assert.equal(r.status,400);assert.deepEqual(r.calls,[]);}
 const bot=await call({email:'pat@example.test',website:'spam',requestKey:key});assert.equal(bot.status,200);assert.deepEqual(bot.calls,[]);
 assert.equal((await call({email:'pat@example.test',requestKey:key},{headers:{origin:'https://other.test'}})).status,403);
 assert.equal((await call({},{method:'GET'})).status,405);
});
test('limits and outages are reported, never shown as success',async()=>{
 const body={email:'pat@example.test',requestKey:key};
 assert.equal((await call(body,{guard:async()=>{throw Object.assign(Error('x'),{status:429});}})).status,429);
 assert.equal((await call(body,{capture:async()=>{throw new MarketingFailure('UNAVAILABLE',503);}})).status,503);
 assert.equal((await call(body,{enabled:()=>false})).status,503);
 assert.equal(signupInput(null),null);
});
