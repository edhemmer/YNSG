'use client';
// Snow watch on Today: forecast for the service area and the on-call snow clients, so nobody is forgotten.
import {useCallback,useEffect,useState} from 'react';
import {sessionFetch} from '../lib/session-fetch';
import type {SnowForecast} from '../lib/snow-watch';

type Client={job:string;request:string;name:string;address:string;phone:string|null;perVisitCents:number;lastCleared:string|null;visits:number;clearedToday:boolean};
type Data={forecast:SnowForecast|null;checkedAt:string|null;clients:Client[]};
const money=(c:number)=>(c/100).toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const ago=(iso:string|null)=>{if(!iso)return '';const m=Math.round((Date.now()-Date.parse(iso))/60000);return m<2?'just now':m<60?`${m} min ago`:`${Math.round(m/60)} hr ago`;};
const shortDate=(d:string)=>new Intl.DateTimeFormat('en-US',{timeZone:'UTC',month:'short',day:'numeric'}).format(new Date(d+'T12:00:00Z'));

function Flake(){return <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9 4l3 2 3-2M9 20l3-2 3 2M4.5 10.5l3-.5-.9-3M19.5 13.5l-3 .5.9 3M19.5 10.5l-3-.5.9-3M4.5 13.5l3 .5-.9 3"/></svg>;}

export default function SnowWatch({organization,onOpenRequest}:{organization:string;onOpenRequest:(id:string)=>void}){
 const [data,setData]=useState<Data|null>(null),[open,setOpen]=useState<boolean|null>(null),[busy,setBusy]=useState<string|null>(null),[error,setError]=useState('');
 const load=useCallback(async()=>{try{const r=await sessionFetch('/api/snow-watch?'+new URLSearchParams({organization}),{cache:'no-store'});if(r.ok)setData(await r.json());}catch{/* card stays hidden */}},[organization]);
 useEffect(()=>{void load();const t=setInterval(()=>void load(),15*60*1000);return()=>clearInterval(t);},[load]);
 if(!data)return null;
 const f=data.forecast,clients=data.clients||[],level=f?.level||'none';
 if(!clients.length&&level==='none')return null;
 const expanded=open??level!=='none';
 const done=clients.filter(c=>c.clearedToday).length;
 async function toggle(c:Client){
  setBusy(c.job);setError('');
  try{const r=await sessionFetch('/api/snow-watch',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({organization,job:c.job,date:today(),cleared:!c.clearedToday})});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'Try again.');setData(x=>x?{...x,clients:d.clients}:x);}
  catch(e){setError(e instanceof Error?e.message:'Try again.');}finally{setBusy(null);}
 }
 return <section id="snow-watch" className={'snow-watch is-'+level} aria-labelledby="snow-watch-title">
  <button type="button" className="sw-head" aria-expanded={expanded} onClick={()=>setOpen(!expanded)}>
   <span className="sw-icon"><Flake/></span>
   <span className="sw-title"><strong id="snow-watch-title">Snow watch</strong><span>{f?.headline||'Checking the forecast…'}</span></span>
   <span className={'sw-badge sw-'+level}>{level==='likely'?'Snow likely':level==='possible'?'Possible':'Clear'}</span>
  </button>
  {expanded&&<div className="sw-body">
   {f&&<ol className="sw-days">{f.days.map(d=><li key={d.date} className={d.inches>=2?'is-heavy':d.inches>=0.5||(d.chance??0)>=50?'is-light':''}><span>{d.label}</span><strong>{d.inches>0?`${d.inches}″`:'—'}</strong><small>{d.chance!==null?`${d.chance}% chance`:d.summary||'No snow'}</small></li>)}</ol>}
   <div className="sw-list-head"><h3>On call <span>{clients.length}</span></h3>{clients.length>0&&<p>{done?`${done} of ${clients.length} cleared today`:`${money(clients.reduce((s,c)=>s+c.perVisitCents,0))} per full round`}</p>}</div>
   {clients.length?<ul className="sw-list">{clients.map(c=><li key={c.job} className={c.clearedToday?'is-done':undefined}>
    <button type="button" className="sw-client" onClick={()=>onOpenRequest(c.request)}><strong>{c.name}</strong><span>{c.address}</span><small>{money(c.perVisitCents)}/visit{c.lastCleared?` · last cleared ${shortDate(c.lastCleared)}`:' · not cleared yet this season'}</small></button>
    <div className="sw-actions">
     {c.phone&&<a className="sw-mini" href={'tel:'+c.phone.replace(/[^+\d]/g,'')} aria-label={'Call '+c.name}>Call</a>}
     {c.address&&<a className="sw-mini" href={'https://maps.google.com/?q='+encodeURIComponent(c.address)} target="_blank" rel="noreferrer" aria-label={'Map to '+c.name}>Map</a>}
     <button type="button" className={'sw-clear'+(c.clearedToday?' is-on':'')} aria-pressed={c.clearedToday} disabled={busy===c.job} onClick={()=>void toggle(c)}>{c.clearedToday?'✓ Cleared':'Cleared'}</button>
    </div>
   </li>)}</ul>:<p className="sw-empty">No on-call snow clients yet. Approved snow estimates show up here automatically.</p>}
   {error&&<p role="alert" className="sw-error">{error}</p>}
   <p className="sw-source">National Weather Service forecast for DeKalb · updated {ago(data.checkedAt)}. You get one email per storm.</p>
  </div>}
 </section>;
}
