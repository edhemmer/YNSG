import {websiteGuard} from '../lib/website-guard.js';
import {captureMarketingLead,marketingListEnabled,MarketingFailure} from '../lib/marketing-db.js';
// Seasonal email sign-up: email plus an optional first name. Saves to the same marketing list as the other
// website forms, so unsubscribes, caps and the monthly note all work the same way. Sends nothing itself.
const clean=(v,max)=>typeof v==='string'&&v.trim().length<=max?v.trim():'';
const markup=/[\u0000-\u001f\u007f<>]/;
const fail=(res,status,error='We could not add you right now. Please try again, or call or text 815-680-1775.')=>res.status(status).json({error});
export function signupInput(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const email=clean(input.email,254).toLowerCase(),name=clean(input.name,120),key=clean(input.requestKey,36);
 if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)||(input.name&&!name&&String(input.name).trim())||markup.test(name)||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(key))return null;
 return {key:key.toLowerCase(),email,name:name||null};
}
export default async function handler(req,res,deps={}){
 const guard=deps.guard||websiteGuard,capture=deps.capture||captureMarketingLead,enabled=deps.enabled||marketingListEnabled;
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return fail(res,405);}
 const origin=req.headers.origin;
 if(origin){try{if(new URL(origin).host!==req.headers.host)return fail(res,403);}catch{return fail(res,403);}}
 if(req.headers['sec-fetch-site']==='cross-site'||Number(req.headers['content-length']||0)>1500||!req.body||typeof req.body!=='object'||Array.isArray(req.body)||Buffer.byteLength(JSON.stringify(req.body))>1500)return fail(res,400,'Please check your email address and try again.');
 if(typeof req.body.website==='string'&&req.body.website.trim())return res.status(200).json({ok:true});
 const parsed=signupInput(req.body);
 if(!parsed)return fail(res,400,'Please check your email address and try again.');
 if(!enabled())return fail(res,503);
 try{
  await guard(req,'request',{key:parsed.key,email:parsed.email});
  await capture(req,{email:parsed.email,name:parsed.name,source:'website-signup'});
 }catch(error){
  if(error?.status===429){res.setHeader('Retry-After','3600');return fail(res,429,'Please wait a few minutes before trying again.');}
  console.warn('Email sign-up not saved',{code:error instanceof MarketingFailure?error.code:'UNAVAILABLE'});
  return fail(res,503);
 }
 return res.status(200).json({ok:true});
}
