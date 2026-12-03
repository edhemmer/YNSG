import {creditTotal} from './invoice-credit-contract.ts';
import {visitState,requestTasks,type InboxRequest,type LinkedQuote,type LinkedJob,type LinkedInvoice} from './request-inbox.ts';

export function serviceNextStep(request:InboxRequest,quotes:LinkedQuote[],jobs:LinkedJob[],invoices:LinkedInvoice[]){
 const balance=invoices.reduce((sum,i)=>sum+Math.max(0,i.total_cents-creditTotal(i.credits)-i.payments.reduce((n,p)=>n+p.cents,0)),0);
 if(['declined','canceled'].includes(request.status))return {step:0,title:'Request closed',detail:'The saved history is available below.',action:'history'};
 const pendingJobs=jobs.filter(j=>j.status!=='canceled'&&!invoices.some(i=>i.job_id===j.id));
 if(invoices.length&&pendingJobs.length===0)return balance>0?{step:6,title:'Record the payment received',detail:'Open the invoice, send its email if needed, then record cash or Zelle after the money arrives.',action:'invoice'}:{step:7,title:invoices.some(i=>creditTotal(i.credits)>0)?'Settled and complete':'Paid and complete',detail:'No balance remains on the issued invoices for this request.',action:'invoice'};
 if(pendingJobs.some(j=>j.status==='completed'))return {step:5,title:'Review and issue the invoice',detail:'The work is complete. Review the saved charges and any tax before issuing the invoice.',action:'work'};
 if(pendingJobs.some(j=>['working','paused'].includes(j.status)))return {step:4,title:'Finish and record the work',detail:'Keep the work record current. When the visit is finished, complete the work and review its invoice.',action:'work'};
 for(const job of pendingJobs.filter(j=>['approved','scheduled','en_route','arrived'].includes(j.status))){
  const quote=quotes.find(q=>q.id===job.quote_id&&q.status==='accepted'),version=quote?.quote_versions.find(v=>v.version===(job.approved_version||quote.current_version));
  if(!version)return {step:3,title:'Review the saved scope and customer agreement',detail:'The approved job could not be matched to an accepted quote version. Review its saved agreement before starting.',action:'work'};
  const visit=request.appointments.find(a=>visitState(a)==='reserved'&&(a.job_id===job.id||(!a.job_id&&jobs.filter(j=>j.status!=='canceled').length===1)));
  if(!visit)return {step:2,title:'Confirm an appointment for the agreed work',detail:'The scope and price are saved. Confirm a matching appointment before starting the timer.',action:'schedule'};
  const start=Date.parse(visit.arrival_at||visit.start_at),end=Date.parse(visit.end_at);
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||!Number.isFinite(version.duration_minutes)||version.duration_minutes<=0)return {step:2,title:'Review the appointment window',detail:'The saved visit time or agreed duration is incomplete. Review and confirm the schedule before starting work.',action:'schedule'};
  if((end-start)/60000<version.duration_minutes)return {step:2,title:'Schedule enough time for the agreed work',detail:`The agreed work needs ${version.duration_minutes/60} hours. Choose a visit window that covers it before starting. The current appointment stays booked until its replacement is approved.`,action:'schedule'};
 }
 if(jobs.some(j=>j.status!=='canceled')&&!request.appointments.some(a=>visitState(a)==='reserved')&&request.appointments.some(a=>a.status==='canceled'))return {step:2,title:'Arrange a replacement appointment',detail:'The earlier visit was canceled. The agreed work and price remain saved.',action:'schedule'};
 if(jobs.some(j=>j.status!=='canceled'&&!['approved','scheduled','en_route','arrived','working','paused','completed'].includes(j.status)))return {step:3,title:'Review the saved job status and agreement',detail:'This job is not in a verified ready-to-work state. Review the saved scope, approval and scheduling before starting.',action:'work'};
 if(jobs.some(j=>['approved','scheduled','en_route','arrived'].includes(j.status)))return {step:4,title:'Ready to start work',detail:'The agreed work and price are saved. Start the timer when work begins.',action:'work'};
 if(quotes.some(q=>q.status==='sent'))return {step:3,title:'Prepare the agreed quote as a job',detail:'Keep the quote on file until the customer agrees. One action then prepares the job without a separate approval form.',action:'work'};
 if(request.appointments.some(a=>visitState(a)==='reserved'))return {step:3,title:'Agree on the work and price',detail:'The appointment is confirmed. Save an agreed quote to prepare the job, or save a quote only if terms are still being discussed.',action:'work'};
 return {step:2,title:request.appointments.some(a=>visitState(a)==='proposal')?'Confirm the requested appointment':'Choose the appointment time',detail:'Review the requested services and choose a valid time. Scheduling does not approve the price.',action:'schedule'};
}

export function invoiceIssuanceReadiness(configuration:Record<string,unknown>|null,taxProfileRequired:boolean){
 const reasons:string[]=[];
 if(!configuration||configuration.sellerVerified!==true||typeof configuration.sellerLegalName!=='string'||configuration.sellerLegalName.trim().length<2)reasons.push('Verify the business seller details in Settings.');
 if(!configuration||typeof configuration.invoiceTerms!=='string'||configuration.invoiceTerms.trim().length<2)reasons.push('Set the invoice payment terms in Settings.');
 if(!taxProfileRequired&&(configuration?.taxTreatmentVerified!==true||configuration.laborTaxTreatment!=='reviewed_non_taxable'))reasons.push('Tax treatment was not reviewed in the saved agreement. Set up reviewed rules in Taxes, then review the applicable rule and customer-approved invoice total.');
 return {ready:reasons.length===0,reasons};
}
export function invoiceDraftFingerprint(lines:Record<string,unknown>[]){
 return JSON.stringify(lines.map(line=>Object.fromEntries(Object.entries({...line,description:typeof line.description==='string'?line.description.trim():line.description}).sort(([a],[b])=>a.localeCompare(b)))));
}

/** Snow clearing has no appointment: an approved snow estimate puts the client on call. */
export function isSnowRequest(request:InboxRequest){return request.original_submission?requestTasks(request.original_submission).some(t=>/snow/i.test(t.service+' '+(t.task||''))):false;}

export type OwnerNextStep=ReturnType<typeof serviceNextStep>&{label?:string};
/** Owner-facing next action is estimate-first: price and send the estimate, wait for approval,
 * then schedule it (or put snow clients on call). An appointment is never the first step. */
export function ownerRequestNextStep(request:InboxRequest,quotes:LinkedQuote[],jobs:LinkedJob[],invoices:LinkedInvoice[]):OwnerNextStep{
 const saved=serviceNextStep(request,quotes,jobs,invoices);
 // An already-started or completed job must never regress to an earlier step.
 if(saved.step===0||saved.step>=5||jobs.some(j=>['working','paused'].includes(j.status)))return saved;
 const reserved=request.appointments.some(a=>visitState(a)==='reserved');
 const accepted=quotes.some(q=>q.status==='accepted');
 if(!accepted){
  // A booked visit or an existing job keeps its saved checks (agreement review, quote preparation).
  if(reserved||jobs.some(j=>j.status!=='canceled'))return saved;
  if(quotes.some(q=>q.status==='sent'))return {step:3,title:'Waiting on estimate approval',detail:'The estimate is with the customer. You’ll get an email when they approve it. Schedule the work after that, or record their approval here if they said yes by phone.',action:'work',label:'View estimate'};
  return {step:1,title:'Send the estimate',detail:'Price the work and send the estimate. Scheduling comes after the customer approves it.',action:'work',label:'Create estimate'};
 }
 if(isSnowRequest(request)&&!reserved)return {step:4,title:'On call for snow',detail:'Approved. No appointment needed: go when 2 inches or more falls, and mark each visit cleared in Snow watch on Today.',action:'work',label:'Open snow job'};
 return saved.action==='schedule'?{...saved,label:'Schedule it'}:saved;
}
