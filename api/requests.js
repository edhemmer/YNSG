import {websiteGuard,websiteRequest} from '../lib/website-guard.js';
import {publicFailure} from '../lib/public-failure.js';
import {appointmentSelection} from '../lib/appointment-window.js';
import { randomUUID } from 'node:crypto';
import { saveCrmRequest, IntakeFailure } from '../lib/public-intake.js';
import {serviceCatalog as tasks} from '../site/service-catalog.js';
import {leadSources} from '../site/lead-sources.js';
const knownSources = new Set(leadSources);
const services = new Set(Object.keys(tasks));
// Do not filter genuine inquiries by town: travel eligibility is an owner decision.
const fail = (res,status,error) => res.status(status).json({error});
const clean = (value,max) => typeof value === 'string' ? value.trim().slice(0,max+1) : '';
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return fail(res,405,'Method not allowed.');}
  const host=req.headers.host;
  const origin=req.headers.origin;
  if(origin){try{if(new URL(origin).host!==host)return fail(res,403,'Request not accepted.');}catch{return fail(res,403,'Request not accepted.');}}
  if(Number(req.headers['content-length']||0)>12000)return fail(res,413,'Request is too large.');
  const raw=req.body;
  if(!raw || typeof raw!=='object' || Array.isArray(raw))return fail(res,400,'Please check the form and try again.');
  if(Buffer.byteLength(JSON.stringify(raw))>12000)return fail(res,413,'Request is too large.');
  // Honeypot rejection occurs before calendar, database or mail provider work.
  if(typeof raw.website==='string'&&raw.website.trim())return res.status(200).json({ok:true});
  if(req.headers['sec-fetch-site']==='cross-site')return fail(res,403,'Request not accepted.');
  if(Object.hasOwn(raw,'requestKey') && (typeof raw.requestKey!=='string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(raw.requestKey)))return fail(res,400,'Please refresh the page before sending your request.');
  const data={service:clean(raw.service,80),task:clean(raw.task,120),description:clean(raw.description,3000),name:clean(raw.name,120),phone:clean(raw.phone,35),email:clean(raw.email,254),street:clean(raw.street,200),city:clean(raw.city,80),preferredTime:clean(raw.preferredTime,180),communityRate:clean(raw.communityRate,10),website:clean(raw.website,200)};
  // Optional marketing answer: blank is omitted; anything outside the fixed list is rejected.
  const leadSource=clean(raw.leadSource,60);
  // Forwarded only after the request_lead_source migration is applied (REQUEST_LEAD_SOURCE_ENABLED=true);
  // until then the answer is validated and dropped so intake can never fail on it.
  if(leadSource){if(!knownSources.has(leadSource))return fail(res,400,'Please check the required fields and try again.');if(process.env.REQUEST_LEAD_SOURCE_ENABLED==='true')data.leadSource=leadSource;}
  // Optional referral name (only with a friend or realtor answer). Forwarded once the call_leads_site_counts_referrals
  // migration is applied (REQUEST_REFERRAL_ENABLED=true); until then it is checked and dropped.
  const referredBy=clean(raw.referredBy,120);
  if(referredBy){if(referredBy.length<2||referredBy.length>120||/[\u0000-\u001f\u007f<>]/.test(referredBy))return fail(res,400,'Please check the required fields and try again.');if(process.env.REQUEST_REFERRAL_ENABLED==='true'&&['Friend, family or neighbor','Realtor or property manager'].includes(data.leadSource||''))data.referredBy=referredBy;}
  // Do you own the property where the work will be done? Tells the owner whether he's talking with the owner or a tenant.
  if(Object.hasOwn(raw,'ownsProperty')&&raw.ownsProperty!==''){const owns=clean(raw.ownsProperty,3);if(!['Yes','No'].includes(owns))return fail(res,400,'Please check the required fields and try again.');data.ownsProperty=owns;}
  if(Object.hasOwn(raw,'postalCode')){data.postalCode=clean(raw.postalCode,5);if(!/^[0-9]{5}$/.test(data.postalCode))return fail(res,400,'Please check the required fields and try again.');}
  const hasServices=Object.hasOwn(raw,'services');
  // A page opened before the weed-management rename may still send the old task name; accept it as the new one.
  const renamedTasks={'Pulling weeds by hand':'Weed pulling','Weed management (no chemicals)':'Weed pulling'};
  const selections=(hasServices ? raw.services : [{service:data.service,task:data.task}]);
  if(Array.isArray(selections))for(const item of selections)if(item&&typeof item==='object'&&typeof item.task==='string'&&Object.hasOwn(renamedTasks,item.task))item.task=renamedTasks[item.task];
  if(!Array.isArray(selections))return fail(res,400,'Please choose at least one job.');
  const validSelections=selections.length>=1 && selections.length<=15 && selections.every(item=>item && typeof item==='object' && !Array.isArray(item) && typeof item.service==='string' && typeof item.task==='string' && services.has(item.service) && (tasks[item.service].includes(item.task) || (item.task==='Not sure yet' && item.service!=='Something else') || (!Array.isArray(raw.services) && item.task==='')) && item.service.length<=80 && item.task.length<=120);
  if(!validSelections)return fail(res,400,'Please check the required fields and try again.');
  const normalized=selections.map(item=>({service:item.service,task:item.task || 'Not sure yet'}));
  if(!validSelections || new Set(normalized.map(item=>`${item.service}::${item.task}`)).size!==normalized.length || ((normalized.some(item=>item.service==='Something else') || !hasServices) && data.description.length<10) || data.city.length<2||data.city.length>80||data.description.length>3000||data.name.length<2||data.name.length>120||data.phone.length<7||data.phone.length>35||data.street.length<5||data.street.length>200||data.email.length>254||data.preferredTime.length>180||!['Yes','No'].includes(data.communityRate)||data.website.length>200||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email))return fail(res,400,'Please check the required fields and try again.');
  let selection;
  if(Object.hasOwn(raw,'appointmentSelection')){
    try{selection=appointmentSelection(raw.appointmentSelection);data.preferredTime=selection.preferredTime;}
    catch{return fail(res,400,'Please check your appointment selection, or send your request without a time.');}
  }
  let heldSelection=null;
  if(selection?.start){
    const hold=raw.appointmentHold;
    if(!hold||typeof hold!=='object'||Array.isArray(hold)||!/^[a-f0-9]{64}$/.test(hold.token||'')||typeof hold.clientKey!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(hold.clientKey))return fail(res,409,'That time is no longer available. Please choose another time.');
    heldSelection={mode:selection.mode,start:selection.start,token:hold.token,clientKey:hold.clientKey};
  }
  try{await websiteGuard(req,'request',{key:raw.requestKey,email:data.email});}catch(error){const out=publicFailure(error);if(out.status===429)res.setHeader('Retry-After','3600');return fail(res,out.status,out.message);}
  const id=raw.requestKey || randomUUID();
  if(process.env.CRM_INTAKE_ENABLED==='true'&&!heldSelection){
    try {
      const result=await saveCrmRequest(req,{...data,services:normalized},id);
      return res.status(200).json(result);
    }catch(error){
      const known=error instanceof IntakeFailure;
      console.error('CRM intake unavailable',{code:known?error.code:'UNAVAILABLE'});
      return fail(res,known?error.status:503,known?error.message:'The form is temporarily unavailable. Please call or text 815-680-1775.');
    }
  }
  try{return res.status(200).json(await websiteRequest(req,{...data,services:normalized},id,process.env,fetch,heldSelection));}
  catch(error){const out=publicFailure(error);return fail(res,out.status,out.message);}
}
