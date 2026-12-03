'use client';
import {sessionFetch} from '../lib/session-fetch';
import JobWorkspace from './job-workspace';
import {CompletedWorkEntry} from './owner-work-entry';
import {useJobClock} from './use-job-clock';
import JobClockDisplay from './job-clock-display';
import {makeCompanionContext,supportTaskLabels,type CompanionContext} from '../lib/job-companion';
import {useState,useRef,useEffect,useCallback,type ReactNode} from 'react';
import {creditTotal} from '../lib/invoice-credit-contract';
import {submissionAddress,requestTasks,requestTiming,visitState,type InboxRequest,type LinkedQuote,type LinkedJob,type LinkedInvoice} from '../lib/request-inbox';
import {fieldWorkflow} from '../lib/field-workflow';
import {isSnowRequest} from '../lib/service-workflow';
import {prepareFieldBrief} from '../lib/field-preparation';
import RequestDetail from './request-detail';
import SchedulingReviewPanel from './scheduling-review-panel';
import EraseRecord from './erase-record';
import Icon from './crm-icons';
import {navigationUrl} from '../lib/day-plan';
import {invoiceNumber} from '../lib/invoice-number';
import {ownerReviewText,ownerReviewEmail,ownerReviewUrl} from '../lib/owner-day';
import {OfficeFieldNotes} from './field-work';
import LeadAssignment from './lead-assignment';
import InvoiceDraft from './invoice-draft';
import InvoiceQuick from './invoice-quick';
import WorkingPrice from './working-price';
import OwnerInvoicePricingSummary from './owner-invoice-pricing-summary';
import TaskTimer from './task-timer';
import EstimateBuilder,{type EstimateResult} from './estimate-builder';
import EstimateDetails,{EstimateStatus,documentFrom,type EstimateDetailsValue} from './estimate-details';
import AppointmentSummary from './appointment-summary';
import InvoiceDelivery from './invoice-delivery';
import InvoicePayments from './invoice-payments';
import RelatedCustomerFiles from './related-customer-files';
import ScheduledInvoice from './scheduled-invoice';
import {useEntrySafety,useUnsavedEntry} from './entry-safety';
import {useFieldCommand} from './use-field-command';
import CustomerPicker from './customer-picker';
import OnSiteExtraReview from './on-site-extra-review';
import UnforeseenJobReview from './unforeseen-job-review';
import {hiddenConditionPreflight} from '../lib/unforeseen-job-cost';
type Job=LinkedJob;
const money=(n:number)=>(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
// Opens while money is owed and stays open afterwards so the receipt confirmation remains visible.
function PaymentRecord({openByDefault,children}:{openByDefault:boolean;children:ReactNode}){
 const [open,setOpen]=useState(openByDefault);
 useEffect(()=>{if(openByDefault)setOpen(true);},[openByDefault]);
 return <details className="workflow-supporting" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>{children}</details>;
}
export default function ServiceWorkflow({organization,request,quotes,jobs,invoices,timezone,canManage,canQuote,canWork,busy,onBusy,onReview,act,fieldAction,onChanged,onCustomer,onNetwork,companyName,officeTools=true,onErased}:{organization:string;request:InboxRequest;quotes:LinkedQuote[];jobs:Job[];invoices:LinkedInvoice[];timezone:string;canManage:boolean;canQuote:boolean;canWork:boolean;busy:boolean;onBusy:(v:boolean)=>void;onReview:()=>void;act:(value:Record<string,unknown>)=>Promise<unknown>;fieldAction:(job:Job,action:'start'|'pause'|'resume')=>Promise<boolean|void>;onChanged:()=>void;onCustomer?:(id:string)=>void;onNetwork?:(tasks:string[],context?:CompanionContext,initialView?:'learn'|'refer')=>void;companyName?:string;officeTools?:boolean;onErased?:()=>void}){
 useEffect(()=>{document.getElementById('job-title-'+request.id)?.focus({preventScroll:true});},[request.id]);
 const task=fieldWorkflow(request,quotes,jobs,invoices),{canLeave}=useEntrySafety();
 const [recordedWork,setRecordedWork]=useState(false);
 const receivedWork=useCallback((record:unknown)=>setRecordedWork(Boolean(record)),[]);
 const prepared=prepareFieldBrief(request,quotes,jobs,invoices);
 const phasePanel=task.kind==='confirm'||task.kind==='agreement'?'plan':task.kind==='invoice'||task.kind==='payment'?'invoice':task.kind==='settled'?'plan':'work';
 const [panel,setPanel]=useState<'plan'|'work'|'invoice'|'details'>(phasePanel),lastPhase=useRef(task.kind);

 const [scheduleOpen,setScheduleOpen]=useState(task.kind==='confirm'),[declineOpen,setDeclineOpen]=useState(false),[workRecordOpen,setWorkRecordOpen]=useState(false);
 useEffect(()=>{if(lastPhase.current!==task.kind){const wasPayment=lastPhase.current==='payment';lastPhase.current=task.kind;if(task.kind==='settled'&&wasPayment)return;setPanel(workRecordOpen&&task.kind==='paused'?'invoice':phasePanel);}},[task.kind,phasePanel,workRecordOpen]);
 const workRecordRef=useRef<HTMLDivElement|null>(null);
 useEffect(()=>{if(workRecordOpen&&workRecordRef.current){workRecordRef.current.scrollIntoView?.({behavior:'smooth',block:'start'});workRecordRef.current.focus?.({preventScroll:true});}},[workRecordOpen]);
 const [childBusy,setChildBusy]=useState<Record<string,boolean>>({}),callbacks=useRef(new Map<string,(v:boolean)=>void>());
 const decision=useFieldCommand('workflow:'+organization+':'+request.id,value=>['PublishQuote','SaveAgreedQuote'].includes(String(value.command))?prepareQuote(value):act(value));
 const blocked=busy||decision.busy||decision.unknown||Object.values(childBusy).some(Boolean);
 useEffect(()=>{onBusy(decision.busy||decision.unknown||Object.values(childBusy).some(Boolean));return()=>onBusy(false);},[childBusy,onBusy,decision.busy,decision.unknown]);
 function busyFor(id:string){if(!callbacks.current.has(id))callbacks.current.set(id,value=>setChildBusy(previous=>previous[id]===value?previous:{...previous,[id]:value}));return callbacks.current.get(id)!;}
 const transition=useRef(false);
 const confirmedVisit=request.appointments.some(a=>visitState(a)==='reserved');
 const timing=requestTiming(confirmedVisit?{...request,appointments:request.appointments.filter(a=>visitState(a)==='reserved')}:request,timezone);
 const proposal=request.appointments.find(a=>visitState(a)==='proposal');
 const j=task.job,q=quotes.find(q=>q.id===j?.quote_id),v=q?.quote_versions.find(v=>v.version===(j?.approved_version??q.current_version));
 const clock=useJobClock(organization,j?.id||null,j?.revision||0);
 async function finishWork(){if(!j||blocked)return;setWorkRecordOpen(true);if(task.kind==='working'){const result=await fieldAction(j,'pause');if(result===false)setWorkRecordOpen(false);return;}setPanel('invoice');}
 async function prepareQuote(value:Record<string,unknown>){
  if(transition.current||busy)return;transition.current=true;
  try{let revision=request.revision;if(request.status==='submitted'){const r=await act({command:'ReviewRequest',id:request.id,revision,status:'reviewing'}) as {ok?:boolean;result?:{revision?:number}}|undefined;if(!r?.ok)return r;if(!Number.isInteger(r.result?.revision))return {ok:false,uncertain:true};revision=r.result!.revision!;}return await act({...value,revision});}
  finally{transition.current=false;}
 }
 function openSchedule(){if(blocked||!canLeave())return;setScheduleOpen(true);}
 const working=task.kind==='working'||task.kind==='paused';
 // Estimate first: the calendar opens only once the estimate is approved (or a visit already exists). Approved snow work is on call.
 const accepted=quotes.some(q=>q.status==='accepted');
 const snowOnCall=accepted&&!confirmedVisit&&isSnowRequest(request);
 const scheduleReady=confirmedVisit||accepted;
 const agreedWork=(task.kind==='ready'||working)&&q?.status==='accepted'&&q.request_id===request.id?v:null;

 const paymentInvoices=invoices.filter(i=>i.total_cents-i.payments.reduce((sum,p)=>sum+p.cents,0)-creditTotal(i.credits)>0);
 const paymentTarget=paymentInvoices[0]?.id||invoices[0]?.id;
 const paymentSections=invoices.filter(i=>i.id===paymentTarget||paymentInvoices.some(unpaid=>unpaid.id===i.id));
 const orderedInvoices=[...paymentSections,...invoices.filter(i=>!paymentSections.some(p=>p.id===i.id))];
 const totalOutstanding=paymentInvoices.reduce((total,i)=>total+Math.max(0,i.total_cents-i.payments.reduce((sum,p)=>sum+p.cents,0)-creditTotal(i.credits)),0);
 // Request → Estimate → Scheduled → Work → Invoice → Paid. A later stage counts earlier ones as done (snow jobs have no set visit).
 const progressDone=[true,quotes.some(q=>['sent','accepted'].includes(q.status)),confirmedVisit||jobs.some(j=>['working','paused','completed'].includes(j.status)),jobs.some(j=>j.status==='completed')||invoices.length>0,invoices.length>0,invoices.length>0&&totalOutstanding===0];
 for(let i=progressDone.length-2;i>=0;i--)if(progressDone[i+1])progressDone[i]=true;
 const progressCurrent=progressDone.indexOf(false);
 const progress=['closed'].includes(task.kind)?undefined:['Request','Estimate','Scheduled','Work','Invoice','Paid'].map((label,i)=>({label,state:(progressDone[i]?'done':i===progressCurrent?'current':'todo') as 'done'|'current'|'todo'}));
 const paymentBalanceNote='Balance shown from saved records. Open the invoice to refresh and verify it before recording a payment.';
 
 return <JobWorkspace id={request.id} title={request.original_submission.name} address={submissionAddress(request.original_submission)} kind={jobs.length?'Service job':'Service request'} status={recordedWork&&!jobs.length?'Work recorded · billing pending':task.label} panel={panel} onPanel={setPanel} blocked={blocked} className="service-workflow field-job" progress={progress} label={'Service workflow for '+request.original_submission.name}
  actions={<><a className="button secondary" href={'tel:'+request.original_submission.phone} aria-label="Call customer"><Icon name="phone"/>Call</a>{navigationUrl(submissionAddress(request.original_submission))&&<a className="button secondary" href={navigationUrl(submissionAddress(request.original_submission))!} target="_blank" rel="noopener noreferrer" aria-label={'Directions to '+request.original_submission.name}><Icon name="pin"/>Directions</a>}</>}
  context={<><section><h2>Appointment</h2><p>{timing.text}</p></section><section><h2>Requested work</h2><ul>{requestTasks(request.original_submission).map((item,index)=><li key={index}>{item.task||item.service}</li>)}</ul></section>{request.original_submission.description&&<section className="job-customer-message"><h2>From the customer</h2><p>{request.original_submission.description}</p></section>}{request.original_submission.leadSource&&<section><h2>Found you through</h2><p>{request.original_submission.leadSource}{request.original_submission.referredBy?` (referred by ${request.original_submission.referredBy})`:''}</p></section>}{v&&<section><h2>Agreed labor</h2><p className="job-context-amount">{money(v.labor_cents)}</p></section>}{totalOutstanding>0&&<section><h2>Outstanding</h2><p className="job-context-amount">{money(totalOutstanding)}</p></section>}</>}
  feedback={decision.unknown&&<div className="note" role="alert"><p>The last action needs confirmation. Check its saved result before making another change.</p><button type="button" disabled={decision.busy} onClick={()=>void decision.run()}>Check saved action</button></div>}>
  <section className="job-record-panel" id={'job-panel-'+request.id+'-plan'} role="tabpanel" aria-labelledby={'job-tab-'+request.id+'-plan'} hidden={panel!=='plan'}>
   <div className="job-panel-heading"><div><h3>Estimate &amp; schedule</h3><p>{requestTasks(request.original_submission).map(t=>t.task||t.service).join(' · ')}</p></div>{canManage&&!confirmedVisit&&task.kind!=='closed'&&<button type="button" className="text-action" disabled={blocked} onClick={()=>{if(canLeave())setDeclineOpen(true);}}>Decline request</button>}</div>
   {scheduleOpen?<SchedulingReviewPanel key={proposal?.id||request.id} organization={organization} requestId={request.id} appointmentId={proposal?.id||null} initialExpanded initialStart={request.original_submission.preferredTime} onBusy={busyFor('schedule')} completed={()=>{setScheduleOpen(false);onChanged();}}/>:snowOnCall?<section className="job-plan-appointment"><h4>On call for snow</h4><p>Approved. No appointment needed: go when 2 inches or more falls, and mark each visit cleared in Snow watch on Today.</p></section>:!scheduleReady?<section className="job-plan-appointment"><h4>Appointment</h4><p>Schedule this after the customer approves the estimate.</p></section>:<section className="job-plan-appointment"><h4>{confirmedVisit?'Scheduled visit':'Appointment'}</h4><p>{timing.text}</p>{canManage&&<button type="button" className="secondary" disabled={blocked} onClick={openSchedule}>{proposal&&confirmedVisit?'Review requested time change':confirmedVisit?'Change appointment':'Choose appointment'}</button>}</section>}
   {proposal&&confirmedVisit&&<p className="note">A new time was requested. Original visit stays booked until you save the replacement.</p>}
  {(task.kind==='confirm'||task.kind==='agreement')&&<section className="workflow-section" id="field-customer-agreement" tabIndex={-1}><h3>Work &amp; estimate</h3>
   {canManage&&requestTasks(request.original_submission).map((task,i)=>{const review=hiddenConditionPreflight(task.service,task.task);return review&&<details key={i} className="note"><summary>Before quoting {task.task||task.service}: {review.title}</summary>{review.hold&&<p role="alert">Do not promise this work without verified licensing and service scope.</p>}<ul>{review.questions.map(q=><li key={q}>{q}</li>)}</ul></details>;})}
   {!quotes.length&&<><p>Enter the work and price. When already agreed, save both and prepare the job in one action.</p>{canQuote&&['submitted','reviewing'].includes(request.status)&&<WorkflowQuoteForm request={request} busy={blocked} submit={value=>decision.run(value).then(ok=>({ok}))} organization={organization} canLink={canManage} onSent={onChanged}/>}</>}
   {quotes.map(q=>{const v=q.quote_versions.find(v=>v.version===q.current_version);return <div key={q.id}><p className="status-pill">{q.status==='accepted'?'Agreed work saved':q.status==='sent'?'Quote saved · awaiting agreement':q.status.replaceAll('_',' ')}</p><p>{v?.scope}</p><p><strong>{v?money(v.labor_cents):'Amount unavailable'}</strong> estimated labor · {(v?.duration_minutes||0)/60} hours</p>{canManage&&<EstimateStatus key={q.id+':'+q.current_version+':'+q.status} organization={organization} quote={q.id} version={q.current_version} status={q.status}/>}{q.status==='sent'&&<p>Keep this as a quote until the customer agrees to the work and price. Then prepare the job in one click.</p>}{canManage&&q.status==='sent'&&!v&&<div className="note" role="alert"><p>The saved quote version cannot be verified. Review its work and price before preparing a job.</p><button type="button" className="secondary" onClick={onReview}>Review quote history</button></div>}{canManage&&q.status==='sent'&&v&&<button type="button" disabled={blocked} onClick={()=>void decision.run({command:'PrepareAgreedQuote',id:q.id,version:q.current_version})}>Prepare agreed job</button>}{canQuote&&q.status==='sent'&&<details><summary>Revise saved quote</summary><WorkflowQuoteForm request={request} busy={blocked} submit={value=>decision.run(value).then(ok=>({ok}))} organization={organization} canLink={false} onSent={onChanged}/></details>}</div>;})}
  </section>}
   {!['confirm','agreement'].includes(task.kind)&&quotes.length>0&&<section className="job-plan-agreement"><h4>Work &amp; price</h4>{quotes.map(quote=>{const approvedJob=jobs.find(job=>job.quote_id===quote.id&&job.approved_version);const version=quote.quote_versions.find(item=>item.version===(quote.status==='accepted'&&approvedJob?.approved_version?approvedJob.approved_version:quote.current_version));return <article key={quote.id}><p>{version?.scope}</p><strong>{version?money(version.labor_cents):'Amount unavailable'}</strong><span> · {quote.status==='accepted'?'Agreed work saved':quote.status.replaceAll('_',' ')}</span>{canManage&&version&&approvedJob&&!invoices.some(i=>i.job_id===approvedJob.id)&&<WorkingPrice key={approvedJob.id} organization={organization} job={approvedJob.id} approvedCents={version.labor_cents}/>}</article>;})}</section>}
   {task.kind==='confirm'&&<p className="job-save-note">Saving the appointment confirms the requested time. Work and price stay on this job.</p>}
  </section>
  <section className="job-record-panel" id={'job-panel-'+request.id+'-work'} role="tabpanel" aria-labelledby={'job-tab-'+request.id+'-work'} hidden={panel!=='work'}>
   {canManage&&!jobs.length&&!['declined','canceled'].includes(request.status)&&<CompletedWorkEntry organization={organization} request={request.id} revision={request.revision} timezone={timezone} description={requestTasks(request.original_submission).map(t=>t.task||t.service).join('\n')} submit={act} blocked={blocked} onBusy={busyFor('completed-entry')} onRecorded={receivedWork}/>}
   <div className="job-panel-heading" {...(agreedWork?{role:"region","aria-label":"Agreed work brief"}:{})}><div><h3>{agreedWork?'Agreed work':'Work'}</h3><p className="field-agreed-scope">{agreedWork?.scope||requestTasks(request.original_submission).map(t=>t.task||t.service).join(' · ')}</p>{agreedWork&&<small>{money(agreedWork.labor_cents)} agreed labor · {agreedWork.duration_minutes/60} hours</small>}</div></div>
   <section className="field-task job-work-controls" aria-label="Current field action">{!working&&<h4>{task.kind==='ready'?'Ready when you are':task.kind==='settled'?'Job finished':'Visit status'}</h4>}
   {j&&<JobClockDisplay seconds={clock.seconds} running={task.kind==='working'} error={clock.error} onRefresh={clock.refresh}/>}
   {task.kind==='ready'&&<button type="button" disabled={blocked||!canWork||!j} onClick={()=>{if(j)void fieldAction(j,'start');}}>Start work<Icon name="arrow"/></button>}
   {working&&j&&<div className="field-command-actions"><button type="button" className="secondary" disabled={blocked||!canWork} onClick={()=>void fieldAction(j,task.kind==='working'?'pause':'resume')}>{task.kind==='working'?'Pause timer':'Resume timer'}</button>{canManage&&<button type="button" disabled={blocked} onClick={()=>void finishWork()}>Finish work<Icon name="arrow"/></button>}</div>}
   {(task.kind==='confirm'||task.kind==='agreement')&&<><p>{task.kind==='confirm'?'Schedule this visit first.':'Save the agreed work and price to prepare the job.'}</p><button type="button" className="secondary" disabled={blocked} onClick={()=>setPanel('plan')}>Go to plan</button></>}
   {task.kind==='invoice'&&<><p>The visit is complete and ready to invoice.</p><button type="button" disabled={blocked} onClick={()=>setPanel('invoice')}>Review invoice</button></>}
   {(task.kind==='settled'||task.kind==='payment')&&<><p>{task.kind==='settled'?'Work is complete and the balance is settled.':'Work is complete. The invoice has an outstanding balance.'}</p><button type="button" className="secondary" onClick={()=>setPanel('invoice')}>View invoice</button>{task.kind==='settled'&&<ReviewAsk organization={organization} name={request.original_submission.name} phone={request.original_submission.phone} email={request.original_submission.email}/>}</>}
   {task.kind==='review'&&<><p>The saved job needs attention before work can continue.</p><button type="button" className="secondary" disabled={blocked} onClick={onReview}>Review saved records</button></>}
   {task.kind==='closed'&&<p>This request is closed. Its records are retained in Details.</p>}
   </section>
   {j&&canManage&&<OfficeFieldNotes key={'work-notes:'+organization+':'+j.id} organization={organization} job={j.id}/>}
   {j&&canManage&&<details className="job-task-breakdown"><summary>Track individual tasks</summary><TaskTimer key={organization+':'+j.id} organization={organization} job={j.id} revision={j.revision} choices={requestTasks(request.original_submission).map(c=>({service:c.service,task:c.task||c.service}))} blocked={blocked} onChanged={onChanged}/></details>}
  </section>
  <section className="job-record-panel" id={'job-panel-'+request.id+'-invoice'} role="tabpanel" aria-labelledby={'job-tab-'+request.id+'-invoice'} hidden={panel!=='invoice'}>
   <div className="job-panel-heading"><div><h3>Invoice &amp; payment</h3><p>{task.kind==='settled'?'Paid and saved.':invoices.length?'Review the invoice and record money received.':'Review actual work and charges in one place.'}</p></div></div>
   {j&&canManage&&(working||task.kind==='invoice')?<div ref={workRecordRef} tabIndex={-1} className="field-work-record" id="field-invoice-draft"><InvoiceQuick key={j.id} requested={requestTasks(request.original_submission).map(item=>item.task&&item.task.trim()?item.task:item.service)} organization={organization} job={j.id} revision={j.revision} completed={j.status==='completed'} blocked={blocked} onBusy={busyFor('work:'+j.id)} saved={onChanged} trackedMinutes={panel==='invoice'&&clock.data&&clock.data.status!=='working'?Math.round(clock.seconds!/60):undefined} suggested={v?{description:v.scope.length<=1000?v.scope:'',chargedCents:v.labor_cents}:undefined} fallback={<InvoiceDraft key={j.id} streamlined requestedServices={requestTasks(request.original_submission).map(item=>item.task&&item.task.trim()?item.task:item.service)} approvedTotalCents={v?.labor_cents??0} trackedMinutes={panel==='invoice'&&clock.data&&clock.data.status!=='working'?Math.round(clock.seconds!/60):undefined} mobile initialExpanded completeOnSave={j.status!=='completed'} organization={organization} job={j.id} revision={j.revision} completed={j.status==='completed'} blocked={blocked} onBusy={busyFor('work:'+j.id)} saved={onChanged} suggestedWork={v?{description:v.scope,chargedCents:v.labor_cents}:undefined}/>}/></div>:!invoices.length&&<section className="job-invoice-preview"><h4>Estimate carried forward</h4>{v?<><p>{v.scope}</p><strong>{money(v.labor_cents)}</strong><p>Actual work and charges will appear here when the visit is finished.</p></>:<><p>Save the work and price in Plan. The invoice will carry those details forward.</p><button type="button" className="secondary" onClick={()=>setPanel('plan')}>Go to plan</button></>}</section>}
  {task.kind==='payment'&&paymentInvoices.length>1&&<nav aria-label="Outstanding invoices">{paymentInvoices.map(i=><a key={i.id} href={i.id===paymentTarget?'#field-payment-record':'#field-payment-'+i.id}>Invoice {invoiceNumber(i.number)} · {money(i.total_cents-i.payments.reduce((n,p)=>n+p.cents,0)-creditTotal(i.credits))}</a>)}</nav>}
  {task.kind==='payment'&&totalOutstanding===0&&<p role="alert">Saved records show no remaining balance; refresh invoice details to resolve the discrepancy.</p>}
  {(task.kind==='payment'||task.kind==='settled')&&(task.kind==='payment'?orderedInvoices:invoices).map(i=><section className="field-invoice" id={i.id===paymentTarget?'field-payment-record':'field-payment-'+i.id} key={i.id}><h3>Invoice {invoiceNumber(i.number)}</h3>{(()=>{const paid=i.payments.reduce((n,p)=>n+p.cents,0),due=i.total_cents-paid-creditTotal(i.credits);return <p className="invoice-money"><strong>{due>0?money(due)+' due':'Paid in full'}</strong> · Total {money(i.total_cents)}{paid>0&&<> · Paid {money(paid)}</>}</p>;})()}{canManage&&<OwnerInvoicePricingSummary organization={organization} job={i.job_id}/>}<div className="invoice-send-actions"><a className="button secondary" href={'/invoice?'+new URLSearchParams({organization,invoice:i.id,request:request.id})}>Review invoice / download PDF</a>{canManage&&<InvoiceDelivery streamlined onBusy={busyFor('email:'+i.id)} organization={organization} invoice={i.id}/>}</div><PaymentRecord openByDefault={task.kind==='payment'&&i.total_cents-i.payments.reduce((n,p)=>n+p.cents,0)-creditTotal(i.credits)>0}><summary>Record customer payment</summary><InvoicePayments streamlined guided onBusy={busyFor('payment:'+i.id)} organization={organization} invoice={i.id} totalCents={i.total_cents} timezone={timezone} onChanged={onChanged}/></PaymentRecord></section>)}
   {task.kind==='payment'&&<p className="tiny">{paymentBalanceNote}</p>}

  </section>
  <section className="job-record-panel job-record-details" id={'job-panel-'+request.id+'-details'} role="tabpanel" aria-labelledby={'job-tab-'+request.id+'-details'} hidden={panel!=='details'}>
  {canManage&&officeTools&&<LeadAssignment key={'assignment:'+organization+':'+request.id} organization={organization} request={request.id}/>}
  <details className="field-job-progress"><summary>Preparation & safety</summary>
  {prepared.preparedActions.length>0&&<details className="field-prepared-actions" aria-label="Prepared administrative actions"><summary>Suggested next actions · {prepared.preparedActions.length} {prepared.preparedActions.length===1?'item':'items'}</summary><ul>{prepared.preparedActions.map((action,i)=><li key={i}>{action.label} <button type="button" className="secondary" disabled={blocked} onClick={()=>{if(action.action==='schedule'){setPanel('plan');openSchedule();}else if(action.action==='invoice'||action.action==='payment')setPanel('invoice');else if(action.action==='agreement'&&task.kind==='agreement')setPanel('plan');else onReview();}}>{action.action==='schedule'?'Review appointment':action.action==='invoice'?'Review invoice':action.action==='payment'?'Review payments':action.action==='agreement'&&task.kind==='agreement'?'Review work & price':'Open request'}</button></li>)}</ul><p className="tiny">Review each item before saving.</p></details>}
  {prepared.notes.length>0&&<details className="note field-auto-preparation" aria-label="Prepared job checks"><summary>Review service notes</summary><ul>{prepared.notes.map((note,i)=><li key={i}>{note}</li>)}</ul></details>}
</details>

  {canManage&&onNetwork&&<p><button type="button" className="secondary" disabled={blocked} onClick={()=>onNetwork(supportTaskLabels(requestTasks(request.original_submission)),makeCompanionContext({request:request.id,customer:request.original_submission.name,phase:task.kind,next:task.next.title,company:companyName,email:request.original_submission.email}),'learn')}>Help with this job</button></p>}

  <details className="field-job-details"><summary>Job details & files</summary>
   {request.appointments.filter(a=>['reserved','proposal','needs_review'].includes(visitState(a))).map(a=><AppointmentSummary key={a.id} visit={a} timezone={timezone}/>)}
   {canManage&&request.customer_id&&onCustomer&&<button type="button" className="secondary" disabled={blocked} onClick={()=>onCustomer(request.customer_id!)}>Customer record & current contacts</button>}
   {canManage&&request.customer_id&&jobs.length>0&&<RelatedCustomerFiles key={organization+':'+request.customer_id} organization={organization} customer={request.customer_id} targets={[...jobs.map(j=>({kind:'job' as const,id:j.id})),...invoices.map(i=>({kind:'invoice' as const,id:i.id}))]} disabled={blocked} onManage={onCustomer?()=>onCustomer(request.customer_id!):undefined}/>}
   {canManage&&confirmedVisit&&<button type="button" className="secondary" disabled={blocked} onClick={openSchedule}>Change appointment</button>}
   {confirmedVisit&&!invoices.length&&<details className="workflow-supporting"><summary>Upcoming invoice preview</summary><ScheduledInvoice compact request={request} quotes={quotes} jobs={jobs} timezone={timezone}/></details>}
   {canManage&&(working||task.kind==='ready')&&<details className="workflow-supporting"><summary>Extra work or unexpected conditions</summary><OnSiteExtraReview/><UnforeseenJobReview/></details>}
  </details>
  <details className="workflow-history"><summary>Request history & agreements</summary><button type="button" className="secondary" disabled={blocked} onClick={onReview}>Open full request</button>{quotes.map(q=><p key={q.id}>Scope & price: {q.status.replaceAll('_',' ')} · {q.quote_versions.find(v=>v.version===q.current_version)?.scope}</p>)}{invoices.map(i=><p key={i.id}>Invoice {invoiceNumber(i.number)} · {money(i.total_cents)} · received {money(i.payments.reduce((sum,p)=>sum+p.cents,0))} · credits {money(creditTotal(i.credits))}</p>)}</details>
   {canManage&&!['working'].includes(task.kind)&&(invoices.length===0?<EraseRecord label="Delete this request" disabled={blocked} consequence={'Removes this request'+(jobs.length||quotes.length?', its quote, job and notes':'')+(request.appointments.length?' and its visit':'')+'. It cannot be undone. If the visit is on your Google Calendar, delete that event there too.'} run={()=>act({command:'EraseRequest',id:request.id,revision:request.revision}) as Promise<{ok?:boolean}|undefined>} onDone={()=>onErased?.()}/>:<p className="tiny">This request has an invoice, so it is kept for your records.</p>)}
  </section>
  {declineOpen&&<RequestDetail onNetwork={onNetwork} companyName={companyName} organization={organization} requestId={request.id} timezone={timezone} canManage={canManage} initialPanel="decline" onClose={()=>setDeclineOpen(false)} onChanged={onChanged} onWork={()=>{setDeclineOpen(false);onChanged();}}/>}
 </JobWorkspace>;
}

function WorkflowQuoteForm({request,busy,submit,organization,canLink,onSent}:{request:InboxRequest;busy:boolean;submit:(value:Record<string,unknown>)=>Promise<unknown>;organization:string;canLink:boolean;onSent:()=>void}){
 const [community,setCommunity]=useState(false),[people,setPeople]=useState(1),[rate,setRate]=useState(''),[rates,setRates]=useState<{standard:number;community:number;minimum:number}|null>(null),[estimate,setEstimate]=useState<EstimateResult|null>(null);
 useEffect(()=>{let active=true;const controller=new AbortController();void sessionFetch('/api/configuration?'+new URLSearchParams({organization}),{cache:'no-store',signal:controller.signal}).then(async response=>{if(!response.ok)return;const data=await response.json(),hourly=data.configuration?.settings?.hourly;if(active&&Number.isSafeInteger(hourly?.standardCents)&&hourly.standardCents>0&&hourly.standardCents<=999999999&&Number.isSafeInteger(hourly?.communityCents)&&hourly.communityCents>0&&hourly.communityCents<=999999999)setRates({standard:hourly.standardCents,community:hourly.communityCents,minimum:Number.isSafeInteger(hourly.minimumMinutes)?hourly.minimumMinutes:120});}).catch(()=>{});return()=>{active=false;controller.abort();};},[organization]);
 const rateCents=rate!==''&&Number.isFinite(Number(rate))?Math.round(Number(rate)*100):rates?(community?rates.community:rates.standard):null;
 const tasks=requestTasks(request.original_submission).map(s=>s.task&&s.task.trim()?s.task:s.service);
 const visit=request.appointments.filter(a=>['reserved','confirmed'].includes(a.status)).at(-1),booked=visit?Math.round((Date.parse(visit.end_at)-Date.parse(visit.start_at))/60000):null;
 const [dirty,setDirty]=useState(false);useUnsavedEntry('quote:'+request.id,dirty);
 const [details,setDetails]=useState<EstimateDetailsValue|null>(null),[sending,setSending]=useState(false),[sendError,setSendError]=useState(''),sendAttempt=useRef<{fingerprint:string;key:string}|null>(null);
 const requestServices=requestTasks(request.original_submission).map(s=>s.service).filter(Boolean) as string[];
 async function sendEstimate(customerId:string|null){
  if(!estimate||!details||estimate.totalCents===null)return;
  const body={publish:{request:request.id,revision:request.revision,scope:estimate.scope,minutes:estimate.minutes,crewSize:people,...(rateCents!==null?{rateCents}:{}),totalCents:estimate.totalCents,community,eligibilityReviewed:community,customerId},document:documentFrom(details,estimate.lines,estimate.totalCents)};
  // Same details reuse the same key, so a retry after a dropped connection never double-saves or double-sends.
  const fingerprint=JSON.stringify(body);if(sendAttempt.current?.fingerprint!==fingerprint)sendAttempt.current={fingerprint,key:crypto.randomUUID()+'-est'};
  setSending(true);setSendError('');
  try{const r=await sessionFetch('/api/estimate-send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({organization,key:sendAttempt.current.key,...body})});const d=await r.json().catch(()=>({}));
   if(!r.ok)throw Error(d.error||'The estimate could not be sent.');sendAttempt.current=null;setDirty(false);onSent();}
  catch(e){setSendError((e instanceof Error?e.message:'The estimate could not be sent.')+' Nothing was emailed. Fix it and tap Send again.');}finally{setSending(false);}
 }
 return <form onChangeCapture={()=>setDirty(true)} onSubmit={e=>{e.preventDefault();if(!estimate)return;const f=new FormData(e.currentTarget);const submitter=(e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null;const agreed=submitter?.value==='agreed';if(submitter?.value==='send'){void sendEstimate((f.get('customerId') as string)||null);return;}void submit({command:agreed?'SaveAgreedQuote':'PublishQuote',id:request.id,revision:request.revision,scope:estimate.scope,minutes:estimate.minutes,crewSize:people,...(rateCents!==null?{rateCents}:{}),...(estimate.totalCents!==null?{totalCents:estimate.totalCents}:{}),community,eligibilityReviewed:community,customerId:f.get('customerId')||null}).then(result=>{if((result as {ok?:boolean}|undefined)?.ok)setDirty(false);});}}><fieldset disabled={busy||sending}>
  <legend>Work and labor estimate</legend>{canLink&&!request.customer_id&&<CustomerPicker organization={organization} onChanged={()=>setDirty(true)}/>}
  <EstimateBuilder key={community?'community':'standard'} bookedMinutes={booked} tasks={tasks} rateCents={rateCents} community={community} people={people} minimumMinutes={rates?.minimum} onChange={(next,edited)=>{setEstimate(next);if(edited)setDirty(true);}}/>
  <details className="estimate-options"><summary>People &amp; rate options</summary><label>Planned people — owner planning<select name="crewSize" value={people} onChange={e=>setPeople(Number(e.target.value))}>{[1,2,3,4,5,6].map(n=><option key={n} value={n}>{n} {n===1?'person':'people'}</option>)}</select></label><label>Hourly rate per person ($)<input type="number" min="0" max="9999999.99" step="0.01" placeholder={rates?String((community?rates.community:rates.standard)/100):'Company rate'} value={rate} onChange={e=>setRate(e.target.value)}/></label><p className="tiny">Leave blank to use your saved rate. Hourly tasks use this rate; project prices stay as entered.</p></details>
  {request.original_submission.communityRate==='Yes'&&<p className="request-rate-note">The customer asked about the Community Rate.</p>}<label className="check"><input type="checkbox" name="community" checked={community} onChange={e=>setCommunity(e.target.checked)}/>Apply Community Rate · eligibility checked</label>
  <EstimateDetails organization={organization} requestServices={requestServices} hourly={Boolean(estimate?.hourly)} onChange={setDetails}/>
  <div className="estimate-send-actions"><button type="submit" value="send" name="quoteAction" disabled={!estimate||!details||estimate.totalCents===null||sending}>{sending?'Sending estimate…':'Save & send estimate to customer'}</button></div>
  {sendError&&<p role="alert" className="error">{sendError}</p>}
  <p className="tiny">The customer gets a branded estimate email with an Approve button. When they approve, the agreed quote is saved, the job is prepared and you get an email.</p>
  <div className="estimate-other-saves"><p className="tiny">Already agreed in person, or not ready to email?</p>
  {canLink&&<button type="submit" value="agreed" name="quoteAction" disabled={!estimate} className="secondary">Save agreed quote &amp; prepare job</button>}<button type="submit" value="quote" name="quoteAction" disabled={!estimate} className="secondary">Save quote only (no email)</button><p className="tiny">Choose “Save agreed quote” only after the customer has agreed to the work and price. A quote-only save does not create or approve a job. You can still change the price on the job and the invoice later.</p></div>
 </fieldset></form>;
}

/** Right after payment is the best moment to ask for a review. Opens the owner's own text or mail app with the
 * review link filled in; nothing is sent until the owner taps send there. */
function ReviewAsk({organization,name,phone,email}:{organization:string;name:string;phone:string;email:string}){
 const url=ownerReviewUrl(organization),text=ownerReviewText(phone,name,url),mail=ownerReviewEmail(email,name,url);
 if(!text&&!mail)return null;
 return <div className="review-ask"><span>Paid and happy? Ask for a Google review now:</span>{text&&<a className="button secondary" href={text}>Text review link</a>}{mail&&<a className="button secondary" href={mail}>Email review link</a>}</div>;
}
