'use client';
// Owner editor for the customer-facing estimate: services (picked or typed), title, conditions, payment and
// how long the estimate stays open. Starts from smart defaults; the owner can change everything per estimate.
import {useEffect,useMemo,useState} from 'react';
import {sessionFetch} from '../lib/session-fetch';
import {defaultConditions,defaultPaymentTerms,validDaysFor,estimateTitle,serviceLabel,uniqueServices,type EstimateDocument,type EstimateDocLine} from '../lib/estimate-document';

export type EstimateDetailsValue=Omit<EstimateDocument,'lines'>;
export default function EstimateDetails({organization,requestServices,hourly,onChange}:{organization:string;requestServices:string[];hourly:boolean;onChange:(v:EstimateDetailsValue|null)=>void}){
 const [catalog,setCatalog]=useState<string[]>([]);
 const [picked,setPicked]=useState<string[]>(()=>uniqueServices(requestServices));
 const [custom,setCustom]=useState('');
 const [title,setTitle]=useState<string|null>(null);
 const [conditions,setConditions]=useState<string|null>(null);
 const [payment,setPayment]=useState(defaultPaymentTerms);
 const [days,setDays]=useState<number|null>(null);
 useEffect(()=>{let active=true;void sessionFetch('/api/owner-catalog?'+new URLSearchParams({organization}),{cache:'no-store'}).then(async r=>{if(!r.ok)return;const d=await r.json();if(active)setCatalog(uniqueServices((d.services||[]).map((s:{name:string})=>s.name)));}).catch(()=>{});return()=>{active=false;};},[organization]);
 const options=useMemo(()=>uniqueServices([...catalog,...picked]),[catalog,picked]);
 const autoTitle=picked.length?estimateTitle(picked):'';
 const autoConditions=defaultConditions(picked,hourly);
 const value:EstimateDetailsValue|null=picked.length&&(title??autoTitle).trim().length>=3?{title:(title??autoTitle).trim(),services:picked,conditions:(conditions??autoConditions).trim(),paymentTerms:payment.trim(),validDays:days??validDaysFor(picked)}:null;
 const signature=JSON.stringify(value);
 useEffect(()=>{onChange(value);},[signature]); // eslint-disable-line react-hooks/exhaustive-deps
 const toggle=(s:string)=>setPicked(p=>p.some(x=>x.toLowerCase()===s.toLowerCase())?p.filter(x=>x.toLowerCase()!==s.toLowerCase()):uniqueServices([...p,s]));
 const add=()=>{const s=custom.trim();if(s.length>=2){setPicked(p=>uniqueServices([...p,s]));setCustom('');}};
 return <fieldset className="estimate-details"><legend>Customer estimate</legend>
  <p className="tiny">Pick every service on this estimate. One service titles it by name; two or more make it a Multi-Service Estimate with the services listed under the title.</p>
  <div className="estimate-service-chips" role="group" aria-label="Services on this estimate">{options.map(s=>{const on=picked.some(x=>x.toLowerCase()===s.toLowerCase());return <button key={s} type="button" className={on?'chip is-on':'chip'} aria-pressed={on} onClick={()=>toggle(s)}>{on?'✓ ':''}{s}</button>;})}</div>
  <div className="estimate-add-service"><label>Add a service by hand<input maxLength={80} value={custom} placeholder="For example: Grab bar installation" onChange={e=>setCustom(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();add();}}}/></label><button type="button" className="secondary" disabled={custom.trim().length<2} onClick={add}>Add</button></div>
  <div className="estimate-title-preview" aria-live="polite"><span className="tiny">Customer sees</span><strong>{value?.title||'Pick at least one service'}</strong>{picked.length>1&&<small>{picked.join(' · ')}</small>}</div>
  <label>Estimate title<input maxLength={120} value={title??autoTitle} onChange={e=>setTitle(e.target.value)}/></label>{title!==null&&<button type="button" className="link" onClick={()=>setTitle(null)}>Use automatic title</button>}
  <label>Conditions<textarea rows={8} maxLength={4000} value={conditions??autoConditions} onChange={e=>setConditions(e.target.value)}/></label>{conditions!==null&&<button type="button" className="link" onClick={()=>setConditions(null)}>Rebuild from services</button>}
  <label>Payment<textarea rows={3} maxLength={1000} value={payment} onChange={e=>setPayment(e.target.value)}/></label>
  <label>Estimate good for (days)<input type="number" min={1} max={180} value={days??validDaysFor(picked)} onChange={e=>setDays(Math.max(1,Math.min(180,Math.round(Number(e.target.value)||30))))}/></label>
 </fieldset>;
}

export function documentFrom(details:EstimateDetailsValue,lines:EstimateDocLine[]|undefined,totalCents:number):EstimateDocument{
 const safe=(lines&&lines.length?lines:[{description:details.title,cents:totalCents}]).map(l=>({description:l.description.trim().slice(0,200),cents:l.cents}));
 const sum=safe.reduce((s,l)=>s+(l.cents??0),0),priced=safe.every(l=>l.cents!==null);
 // Shown prices must add up to the saved total; otherwise show the work list without per-line prices.
 return {...details,lines:priced&&sum!==totalCents?safe.map(l=>({...l,cents:null})):safe};
}
export {serviceLabel};

type SentEstimate={version:number;title:string;services:string[];lines:EstimateDocLine[];totalCents:number;conditions:string;paymentTerms:string;validDays:number;recipient:string;sentAt:string};
const mailLabel:Record<string,string>={pending:'Queued to send',leased:'Sending',sending:'Sending',accepted:'Emailed',failed:'Retrying',needs_reconciliation:'Check delivery',dead_letter:'Not delivered',suppressed:'Replaced'};
/** Shows the last estimate emailed for a quote and lets the owner resend that same estimate. */
export function EstimateStatus({organization,quote,version,status}:{organization:string;quote:string;version:number;status:string}){
 const [data,setData]=useState<{estimate:SentEstimate|null;delivery:string|null}|null>(null),[busy,setBusy]=useState(false),[note,setNote]=useState(''),[reload,setReload]=useState(0);
 useEffect(()=>{let active=true;void sessionFetch('/api/estimate-send?'+new URLSearchParams({organization,quote}),{cache:'no-store'}).then(async r=>{if(r.ok&&active)setData(await r.json());}).catch(()=>{});return()=>{active=false;};},[organization,quote,reload]);
 const e=data?.estimate;if(!e)return null;
 const sent=new Date(e.sentAt).toLocaleDateString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
 const current=e.version===version;
 async function resend(){if(!e)return;setBusy(true);setNote('');try{const r=await sessionFetch('/api/estimate-send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({organization,quote,version,key:crypto.randomUUID()+'-resend',document:{title:e.title,services:e.services,lines:e.lines,conditions:e.conditions,paymentTerms:e.paymentTerms,validDays:e.validDays}})});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'Could not resend.');setNote('Sent again. The new email replaces the earlier link.');setReload(n=>n+1);}catch(err){setNote(err instanceof Error?err.message:'Could not resend.');}finally{setBusy(false);}}
 return <div className="estimate-status"><p><strong>{e.title}</strong>{e.services.length>1&&<span className="tiny"> · {e.services.join(' · ')}</span>}</p>
  <p className="tiny">{status==='accepted'?'Approved by the customer.':`${current?'':'Earlier version · '}${data?.delivery?mailLabel[data.delivery]||data.delivery:'Saved'} to ${e.recipient} · ${sent}${status==='sent'?' · waiting for approval':''}`}</p>
  {status==='sent'&&current&&<button type="button" className="secondary" disabled={busy} onClick={()=>void resend()}>{busy?'Sending…':'Resend estimate'}</button>}{note&&<p role="status" className="tiny">{note}</p>}</div>;
}
