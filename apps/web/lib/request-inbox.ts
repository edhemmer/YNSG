import type {InvoiceCredit} from './invoice-credit-contract.ts';
import {creditTotal} from './invoice-credit-contract.ts';
export type Submission={name:string;phone:string;email:string;street:string;city:string;postalCode?:string;state?:string;region?:string;description?:string;preferredTime?:string;communityRate?:string;ownsProperty?:string;leadSource?:string;referredBy?:string;service?:string;task?:string;services?:{service:string;task:string}[]};
export type Visit={id:string;request_id:string;job_id?:string|null;status:string;revision:number;start_at:string;end_at:string;arrival_at:string;expires_at:string|null;replaces_id:string|null;customer_response:string};
export type InboxRequest={id:string;customer_id?:string|null;status:string;revision:number;created_at:string;original_submission:Submission;appointments:Visit[]};
export type LinkedQuote={id:string;request_id:string;status:string;current_version:number;created_at?:string;quote_versions:{version:number;scope:string;labor_cents:number;duration_minutes:number;crew?:import('./crew-billing.ts').CrewTerms}[]};
export type LinkedJob={id:string;quote_id:string;approved_version?:number;status:string;revision:number};
export type LinkedInvoice={id:string;job_id:string;number:number;total_cents:number;credits?:InvoiceCredit[];payments:{cents:number}[]};
export type InboxData={assignments?:{request:string;technician:string|null;name:string;archived:boolean}[];technicians?:{id:string;name:string}[];requests:InboxRequest[];total:number;needsReview:number;page:number;hasMore:boolean;checkedAt:string;quotes:LinkedQuote[];jobs:LinkedJob[];invoices:LinkedInvoice[];preferences:{id:string;request_id:string;preferred_local_start:string|null;note:string;timezone:string}[]};
export const requestTasks=(r:Submission)=>r.services?.length?r.services:[{service:r.service||'Service request',task:r.task||'Details to review'}];
export function requestTiming(r:InboxRequest,timezone:string,now=Date.now()) {
 const visit=r.appointments.find(v=>visitState(v,now)==='proposal')||r.appointments.find(v=>visitState(v,now)==='reserved');
 if(visit){const start=visit.arrival_at||visit.start_at; if(Number.isFinite(Date.parse(start)))return {label:visit.status==='reserved'?'Confirmed appointment':'Requested appointment',text:new Intl.DateTimeFormat('en-US',{timeZone:timezone,weekday:'short',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(new Date(start))};}
 const preferred=r.original_submission.preferredTime?.trim();
 if(preferred){
  const local=preferred.match(/^(\d{4}-\d{2}-\d{2})(?: at |T)(\d{2}):(\d{2})(?:\b|$)/);
  if(local){const day=new Date(local[1]+'T12:00:00Z'),hour=Number(local[2]),minute=Number(local[3]);
   if(Number.isFinite(day.getTime())&&day.toISOString().slice(0,10)===local[1]&&hour<24&&minute<60)return {label:'Requested appointment',text:new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric',year:'numeric'}).format(day)+` · ${hour%12||12}:${local[3]} ${hour>=12?'PM':'AM'} · ${timezone.replaceAll('_',' ')}`};
  }
  return {label:'Requested timing',text:preferred+' · '+timezone.replaceAll('_',' ')};
 }
 return {label:'Appointment time',text:'No time selected — choose a time in Review'};
}
export function visitState(v:Pick<Visit,'status'|'expires_at'>,now=Date.now()){
 if(['held','proposal'].includes(v.status)&&v.expires_at&&Date.parse(v.expires_at)<=now)return 'expired';
 return v.status;
}
export function requestStage(r:InboxRequest,now=Date.now()){
 if(['declined','canceled'].includes(r.status))return {label:r.status==='declined'?'Declined':'Canceled',tone:'neutral',next:'View history'};
 if(r.appointments.some(a=>visitState(a,now)==='proposal'))return {label:'Needs approval',tone:'amber',next:'Review appointment'};
 if(r.appointments.some(a=>visitState(a,now)==='reserved'))return {label:'Confirmed',tone:'green',next:'Manage visit'};
 if(r.appointments.some(a=>visitState(a,now)==='needs_review'))return {label:'Schedule needs review',tone:'amber',next:'Review schedule'};
 if(r.status==='submitted')return {label:'New request',tone:'blue',next:'Review request'};
 if(r.status==='reviewing')return {label:'Under review',tone:'amber',next:'Choose next step'};
 if(r.status==='quoted')return {label:'Quoted',tone:'violet',next:'Review quote'};
 return {label:r.status.replaceAll('_',' '),tone:'neutral',next:'Open request'};
}
/** Where the whole job stands, request through payment, for the Requests list. Attention states (declined, a time to approve) win. */
export function pipelineStage(r:InboxRequest,quotes:LinkedQuote[],jobs:LinkedJob[],invoices:LinkedInvoice[],now=Date.now()){
 const base=requestStage(r,now);
 if(['declined','canceled'].includes(r.status)||r.appointments.some(a=>['proposal','needs_review'].includes(visitState(a,now))))return base;
 if(invoices.length){const due=invoices.reduce((n,i)=>n+Math.max(0,i.total_cents-i.payments.reduce((t,p)=>t+p.cents,0)-creditTotal(i.credits)),0);
  return due>0?{label:'Awaiting payment',tone:'amber',next:'Record payment'}:{label:'Paid',tone:'green',next:'View job'};}
 const live=jobs.filter(j=>j.status!=='canceled');
 if(live.some(j=>j.status==='completed'))return {label:'Ready to invoice',tone:'amber',next:'Send invoice'};
 if(live.some(j=>['working','paused'].includes(j.status)))return {label:'In progress',tone:'blue',next:'Continue job'};
 if(r.appointments.some(a=>visitState(a,now)==='reserved'))return {label:'Scheduled',tone:'green',next:'Manage visit'};
 if(quotes.some(q=>q.status==='accepted')||live.length)return {label:'Estimate approved',tone:'green',next:'Schedule the work'};
 if(quotes.some(q=>q.status==='sent'))return {label:'Estimate sent',tone:'violet',next:'Await approval'};
 return base;
}
// Business hours (Mon-Fri, 8 AM-5 PM, Central) a new request has waited. Past 9 business hours (one full
// business day) it is late: fast replies win most home-service jobs.
export function businessHoursWaiting(createdAt:string,now=Date.now(),timezone='America/Chicago'){
 const start=Date.parse(createdAt);if(!Number.isFinite(start)||start>=now)return 0;
 const fmt=new Intl.DateTimeFormat('en-US',{timeZone:timezone,weekday:'short',hour:'numeric',hour12:false});
 let minutes=0;
 // Walk in 30-minute steps; capped at 14 days so an old record stays cheap.
 for(let t=start,end=Math.min(now,start+14*86400000);t<end;t+=1800000){
  const parts=fmt.formatToParts(new Date(t)),day=parts.find(p=>p.type==='weekday')?.value,hour=Number(parts.find(p=>p.type==='hour')?.value)%24;
  if(day!=='Sat'&&day!=='Sun'&&hour>=8&&hour<17)minutes+=Math.min(30,(end-t)/60000);
 }
 return Math.round(minutes/60*10)/10;
}
export function waitBadge(r:InboxRequest,now=Date.now(),timezone='America/Chicago'):{text:string;late:boolean}|null{
 if(r.status!=='submitted'||r.appointments.length)return null;
 const hours=businessHoursWaiting(r.created_at,now,timezone);
 return {text:hours<1?'New':hours<9?`Waiting ${Math.floor(hours)} business hr`:`Waiting ${Math.floor(hours/9)} business day${Math.floor(hours/9)===1?'':'s'}`,late:hours>=9};
}
// A sent estimate with no answer after 7 days is the moment to call, not to wait for the email reminder.
export function quoteFollowUp(quotes:LinkedQuote[],now=Date.now()):{days:number}|null{
 const open=quotes.filter(q=>q.status==='sent'&&q.created_at).map(q=>Math.floor((now-Date.parse(q.created_at!))/86400000)).filter(d=>Number.isFinite(d)&&d>=7);
 return open.length?{days:Math.max(...open)}:null;
}
// PostgREST OR clauses use a small literal-only search alphabet. No filter syntax
// or wildcard characters from the search input can become query operators.
export function inboxSearch(value:string){return value.normalize('NFKC').replace(/[^\p{L}\p{N} @+.'’\-]/gu,' ').replace(/\s+/g,' ').trim().slice(0,100);}

export function submissionAddress(s:Submission){return [s.street,s.city,s.state||s.region,s.postalCode].filter(Boolean).join(', ');}
