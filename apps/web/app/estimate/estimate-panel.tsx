'use client';
import {useEffect,useRef,useState} from 'react';
import {tidyCity,tidyState} from '../../lib/estimate-document';
type Line={description:string;cents:number|null};
type Context={company:string;phone:string;website:string;name:string;address:string;mailingAddress?:string|null;title:string;services:string[];lines:Line[];totalCents:number;
 conditions:string;paymentTerms:string;sentAt:string;validUntil:string;number:string;status:'open'|'approved'|'declined'|'replaced'|'closed';approvedAt:string|null};
const money=(c:number)=>(c/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
const day=(iso:string)=>new Date(iso).toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'America/Chicago'});
async function call(body:unknown){
 const r=await fetch('/api/estimate-link',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
 const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'Please try again.');return d;
}
// "123 Main St, dekalb, il" -> "123 Main St, DeKalb, IL" (older records were saved as typed).
const tidyAddress=(a:string)=>{const p=a.split(',').map(x=>x.trim());if(p.length>=2)p[1]=tidyCity(p[1]!);if(p.length>=3)p[2]=tidyState(p[2]!);return p.filter(Boolean).join(', ');};
const bullets=(t:string)=>t.split(/\n+/).map(l=>l.replace(/^\s*[•\-*]\s*/,'').trim()).filter(Boolean);
const newKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(18)),b=>b.toString(16).padStart(2,'0')).join('');

// Customer view of an emailed estimate. The token stays in memory only; it came from the URL fragment.
// The email's "Accept estimate" button opens this page at the approval form; its "Decline" link opens the decline step.
export default function EstimatePanel(){
 const token=useRef(''),approveKey=useRef(''),declineKey=useRef(''),nameInput=useRef<HTMLInputElement>(null),approveBox=useRef<HTMLElement>(null);
 const [ctx,setCtx]=useState<Context|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[name,setName]=useState(''),[agree,setAgree]=useState(false),[done,setDone]=useState<''|'approved'|'declined'>('');
 const [intent,setIntent]=useState<'approve'|'decline'>('approve'),[reason,setReason]=useState('');
 useEffect(()=>{
  // Keep the token in memory and drop it from the address bar (survives effect re-runs).
  const params=new URLSearchParams(location.hash.slice(1));
  const t=token.current||params.get('token')||'';
  token.current=t;if(location.hash)history.replaceState(null,'',location.pathname);
  const action=params.get('action');if(action==='decline')setIntent('decline');
  if(!/^[A-Za-z0-9_-]{43}$/.test(t)){setError('Open the estimate link from your email to see your estimate.');setLoading(false);return;}
  let active=true;void call({operation:'open',token:t}).then(d=>{if(!active)return;setCtx(d.context);
   // Came from a button in the email: take the customer straight to that step.
   if(action==='accept'||action==='decline')requestAnimationFrame(()=>{approveBox.current?.scrollIntoView({behavior:'smooth',block:'start'});if(action==='accept')nameInput.current?.focus({preventScroll:true});});
  }).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[]);
 async function approve(e:React.FormEvent){
  e.preventDefault();if(!agree||name.trim().length<2)return;setBusy(true);setError('');
  approveKey.current||=newKey();
  try{const d=await call({operation:'approve',token:token.current,name:name.trim(),key:approveKey.current});if(d.context)setCtx(d.context);setDone('approved');}
  catch(err){setError(err instanceof Error?err.message:'Please try again.');}finally{setBusy(false);}
 }
 async function decline(e:React.FormEvent){
  e.preventDefault();setBusy(true);setError('');
  declineKey.current||=newKey();
  try{const d=await call({operation:'decline',token:token.current,reason:reason.trim(),key:declineKey.current});if(d.context)setCtx(d.context);setDone('declined');}
  catch(err){setError(err instanceof Error?err.message:'Please try again.');declineKey.current='';}finally{setBusy(false);}
 }
 if(loading)return <main id="main" className="estimate-page"><p className="estimate-loading">Loading your estimate…</p></main>;
 if(!ctx)return <main id="main" className="estimate-page"><section className="estimate-sheet estimate-sheet-empty"><div className="estimate-topbar"/><img className="estimate-logo" src="/brand/ynsg-logo.jpg" alt="Your Neighborhood Service Guy" width="210" height="140"/><p role="alert" className="estimate-alert">{error}</p><p>Questions? Call <a href="tel:+18156801775">815-680-1775</a>.</p></section></main>;
 const priced=ctx.lines.every(l=>l.cents!==null),multi=ctx.services.length>1,snow=ctx.services.some(s=>/snow/i.test(s)),perVisit=ctx.lines.length>0&&ctx.lines.every(l=>/per visit/i.test(l.description)),tel='tel:'+ctx.phone.replace(/[^+0-9]/g,'');
 return <main id="main" className="estimate-page">
  <article className="estimate-sheet">
   <div className="estimate-topbar"><span>We’re Here to Help.</span></div>
   <header className="estimate-head">
    <img className="estimate-logo" src="/brand/ynsg-logo.jpg" alt={ctx.company+' logo'} width="210" height="140"/>
    <div className="estimate-contact"><strong>{ctx.company}</strong><a href={tel}>{ctx.phone}</a><span>{ctx.website}</span></div>
   </header>
   <div className="estimate-banner">
    <p className="estimate-number">{ctx.title}</p>
    <h1 className="estimate-total">{money(ctx.totalCents)}{perVisit&&<span> per visit</span>}</h1>
    {multi&&<p className="estimate-services">{ctx.services.join(' · ')}</p>}
    <p className="estimate-id">Estimate {ctx.number}</p>
   </div>
   <dl className="estimate-meta">
    <div><dt>{ctx.mailingAddress?'Mail to':'Prepared for'}</dt><dd>{ctx.name}{ctx.mailingAddress?<><br/>{ctx.mailingAddress}</>:ctx.address&&<><br/>{tidyAddress(ctx.address)}</>}</dd></div>
    {ctx.mailingAddress&&ctx.address&&<div className="estimate-meta-wide"><dt>Service location</dt><dd>{tidyAddress(ctx.address)}</dd></div>}
    <div><dt>Date</dt><dd>{day(ctx.sentAt)}</dd></div>
    <div><dt>Good through</dt><dd>{day(ctx.validUntil)}</dd></div>
   </dl>
   <table className="estimate-lines"><thead><tr><th scope="col">The work</th>{priced&&<th scope="col" className="num">Price</th>}</tr></thead>
    <tbody>{ctx.lines.map((l,i)=><tr key={i}><td>{l.description}</td>{priced&&<td className="num">{money(l.cents!)}</td>}</tr>)}</tbody>
    <tfoot><tr><th scope="row">Estimate total</th><td className="num">{money(ctx.totalCents)}</td></tr></tfoot>
   </table>
   {ctx.conditions&&<section className="estimate-block"><h2>Good to know</h2><ul className="estimate-list">{bullets(ctx.conditions).map((l,i)=><li key={i}>{l}</li>)}</ul></section>}
   {ctx.paymentTerms&&<section className="estimate-block estimate-pay"><h2>Payment</h2><p className="estimate-pre">{ctx.paymentTerms}</p></section>}
   <section ref={approveBox} className={'estimate-approve'+(ctx.status==='declined'?' is-declined':'')} aria-live="polite">
    {ctx.status==='approved'?<div className="estimate-approved"><p className="estimate-badge">Approved</p><h2>{done==='approved'?'Thank you! Your estimate is approved.':'This estimate is approved.'}</h2><p>{ctx.approvedAt?`Approved ${day(ctx.approvedAt)}. `:''}{snow?'You’re on our snow list. We’ll come out when 2 inches or more falls.':'We’ll reach out to get you on the schedule.'} Questions? Call <a href={tel}>{ctx.phone}</a>.</p></div>
    :ctx.status==='declined'?<div className="estimate-declined"><p className="estimate-badge estimate-badge-muted">Declined</p><h2>{done==='declined'?'Thanks for letting us know.':'This estimate was declined.'}</h2><p>No problem at all. If your plans change or you’d like a different scope, call or text <a href={tel}>{ctx.phone}</a> and we’ll put together a fresh estimate.</p></div>
    :ctx.status!=='open'?<div><h2>This estimate is no longer open.</h2><p>{ctx.status==='replaced'?'A newer estimate was sent. Please use the most recent email.':'Please call us for an updated estimate.'} <a href={tel}>{ctx.phone}</a></p></div>
    :intent==='decline'?<form onSubmit={decline} className="estimate-decline-form">
      <h2>Decline this estimate?</h2>
      <p>That’s okay. Letting us know helps us plan. Nothing is charged either way.</p>
      <label>Anything we should know? <span className="estimate-optional">(optional)</span><textarea rows={3} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)} placeholder="For example: timing, price or scope"/></label>
      {error&&<p role="alert" className="estimate-alert">{error}</p>}
      <div className="estimate-actions"><button type="submit" className="estimate-decline-confirm" disabled={busy}>{busy?'Sending…':'Yes, decline estimate'}</button><button type="button" className="estimate-link-button" onClick={()=>{setIntent('approve');setError('');}}>Go back to the estimate</button></div>
     </form>
    :<form onSubmit={approve}>
      <p className="estimate-step">Last step</p>
      <h2>Ready to go?</h2>
      <p>{snow?'Accepting puts you on our snow list for the season. Nothing is charged today.':'Accepting lets us put you on the schedule. Nothing is charged today.'}</p>
      <label>Your full name<input ref={nameInput} autoComplete="name" required minLength={2} maxLength={120} value={name} onChange={e=>setName(e.target.value)}/></label>
      <label className="estimate-check"><input type="checkbox" checked={agree} onChange={e=>setAgree(e.target.checked)}/>I accept this estimate and its conditions.</label>
      {error&&<p role="alert" className="estimate-alert">{error}</p>}
      <div className="estimate-actions"><button type="submit" className="estimate-accept" disabled={busy||!agree||name.trim().length<2}>{busy?'Accepting…':'Accept estimate'}</button><a className="estimate-call" href={tel}>Call with questions</a></div>
      <p className="estimate-decline-row">Not moving forward? <button type="button" className="estimate-link-button" onClick={()=>{setIntent('decline');setError('');}}>Decline this estimate</button></p>
     </form>}
   </section>
   <footer className="estimate-foot"><button type="button" className="estimate-print" onClick={()=>window.print()}>Print or save as PDF</button><p>Your Neighborhood Service Guy LLC · DeKalb to St. Charles, Illinois</p></footer>
  </article>
 </main>;
}
