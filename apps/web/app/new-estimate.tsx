'use client';
// One-screen estimate, Jobber-style: client, services with prices, total, then send. No dates or scheduling.
import {useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {sessionFetch} from '../lib/session-fetch';
import {jobMenu,menuPriceCents,liveDefaultRates,type MenuItem} from '../lib/job-menu';
import {linesFromRequest} from '../lib/estimate-from-request';
import {defaultConditions,defaultPaymentTerms,validDaysFor,estimateTitle,serviceLabel,tidyCity,tidyState,uniqueServices} from '../lib/estimate-document';

type Client={id:string;name:string;phone:string|null;email:string|null;street:string|null;city:string|null;state:string|null;postalCode:string|null};
type Line={key:string;menuId?:string;service?:string;method?:MenuItem['method'];description:string;price:string;minutes:number};
type Done={request:string;sent:boolean;recipient:string|null;name:string};
/** A request already in the inbox: the estimate keeps its client and address and starts from what was asked for. */
export type EstimateFromRequest={id:string;revision:number;customerId:string|null;name:string;phone:string;email:string;street:string;city:string;state:string;postalCode:string;services:{service:string;task:string}[]};
type Props={organization:string;onClose:()=>void;onOpenRequest:(id:string)=>void;fromRequest?:EstimateFromRequest};

const money=(c:number)=>(c/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
const toCents=(v:string)=>{const n=Number(v.replace(/[$,\s]/g,''));return Number.isFinite(n)&&n>=0?Math.round(n*100):null;};
const dollars=(c:number)=>(c/100).toFixed(2);
const blankClient={name:'',phone:'',email:'',street:'',city:'',state:'IL',postalCode:''};
const groups=Array.from(new Set(jobMenu.map(i=>i.service)));

export default function NewEstimate(props:Props){
 const [mounted,setMounted]=useState(false);useEffect(()=>setMounted(true),[]);
 // Rendered at the page root so no workspace layer can sit above the sheet.
 return mounted?createPortal(<EstimateSheet {...props}/>,document.body):null;
}
function EstimateSheet({organization,onClose,onOpenRequest,fromRequest:fr}:Props){
 const [mode,setMode]=useState<'search'|'new'|'picked'>(fr?(fr.customerId?'picked':'new'):'search');
 const [query,setQuery]=useState(''),[clients,setClients]=useState<Client[]>([]),[searching,setSearching]=useState(false);
 const [picked,setPicked]=useState<Client|null>(fr?.customerId?{id:fr.customerId,name:fr.name,phone:fr.phone||null,email:fr.email||null,street:fr.street||null,city:fr.city||null,state:fr.state||null,postalCode:fr.postalCode||null}:null),[form,setForm]=useState(fr&&!fr.customerId?{name:fr.name,phone:fr.phone,email:fr.email,street:fr.street,city:fr.city,state:fr.state||'IL',postalCode:fr.postalCode}:blankClient);
 const [lines,setLines]=useState<Line[]>(()=>fr?linesFromRequest(fr.services):[]),[picker,setPicker]=useState(false),[menuQuery,setMenuQuery]=useState(''),[community,setCommunity]=useState(false);
 // Tapping a price clears it for typing (the old amount shows faintly); leaving it empty puts the old amount back.
 const [editing,setEditing]=useState<{key:string;prior:string}|null>(null);
 const [termsOpen,setTermsOpen]=useState(false),[title,setTitle]=useState<string|null>(null),[conditions,setConditions]=useState<string|null>(null),[payment,setPayment]=useState(defaultPaymentTerms),[days,setDays]=useState<number|null>(null);
 const [catalog,setCatalog]=useState<{id:string;name:string}[]>([]);
 // Landlords and other owners who live elsewhere: mail and bills go to a different address than the work location.
 const [mailOn,setMailOn]=useState(false),[mail,setMail]=useState({street:'',city:'',state:'IL',postalCode:''});
 const [problems,setProblems]=useState<Record<string,string>>({}),[error,setError]=useState(''),[busy,setBusy]=useState<null|'save'|'send'>(null),[done,setDone]=useState<Done|null>(null);
 const attempt=useRef<{fingerprint:string;key:string}|null>(null);
 const sheet=useRef<HTMLDivElement>(null);

 useEffect(()=>{const prior=document.body.style.overflow;document.body.style.overflow='hidden';sheet.current?.focus();return()=>{document.body.style.overflow=prior;};},[]);
 useEffect(()=>{let active=true;void sessionFetch('/api/owner-catalog?'+new URLSearchParams({organization}),{cache:'no-store'}).then(async r=>{if(r.ok&&active)setCatalog((await r.json()).services||[]);}).catch(()=>{});return()=>{active=false;};},[organization]);
 useEffect(()=>{if(mode!=='search')return;let active=true;setSearching(true);const t=setTimeout(()=>{void sessionFetch('/api/estimate-new?'+new URLSearchParams({organization,query:query.trim()}),{cache:'no-store'}).then(async r=>{if(r.ok&&active)setClients((await r.json()).clients||[]);}).catch(()=>{}).finally(()=>{if(active)setSearching(false);});},220);return()=>{active=false;clearTimeout(t);};},[organization,query,mode]);

 const priced=lines.map(l=>toCents(l.price));
 const total=priced.reduce<number>((s,c)=>s+(c??0),0);
 const timed=lines.filter(l=>l.method==='task'||l.method==='hourly');
 const rate=community?liveDefaultRates.communityCents:liveDefaultRates.standardCents;
 const minimumCents=Math.round(liveDefaultRates.minimumMinutes*rate/60);
 const timedCents=timed.reduce((s,l)=>s+(toCents(l.price)??0),0);
 const hasMinimum=lines.some(l=>l.menuId==='visit-minimum');
 const services=useMemo(()=>uniqueServices(lines.filter(l=>l.service).map(l=>l.service!)),[lines]);
 const labels=services.length?services:['Home Service'];
 const autoTitle=estimateTitle(labels);
 const autoConditions=defaultConditions(labels,timed.length>0);
 const filteredMenu=useMemo(()=>{const q=menuQuery.trim().toLowerCase();return groups.map(g=>({group:g,items:jobMenu.filter(i=>i.service===g&&(!q||i.name.toLowerCase().includes(q)||g.toLowerCase().includes(q)))})).filter(g=>g.items.length);},[menuQuery]);

 function addItem(item:MenuItem){setLines(ls=>[...ls,{key:crypto.randomUUID(),menuId:item.id,service:item.service,method:item.method,description:item.name,price:dollars(menuPriceCents(item,community?'community':'standard')),minutes:item.minutes}]);setPicker(false);setMenuQuery('');clearProblem('lines');}
 function addCustom(){setLines(ls=>[...ls,{key:crypto.randomUUID(),description:menuQuery.trim()||'',price:'',minutes:60}]);setPicker(false);setMenuQuery('');clearProblem('lines');}
 function addMinimum(){setLines(ls=>[...ls,{key:'visit-minimum',menuId:'visit-minimum',description:`Visit minimum (${liveDefaultRates.minimumMinutes/60} hours)`,price:dollars(Math.max(0,minimumCents-timedCents)),minutes:0}]);}
 function update(key:string,patch:Partial<Line>){setLines(ls=>ls.map(l=>l.key===key?{...l,...patch}:l));clearProblem('line-'+key);}
 function toggleCommunity(on:boolean){setCommunity(on);setLines(ls=>ls.map(l=>{const item=jobMenu.find(i=>i.id===l.menuId);return item&&item.method!=='flat'?{...l,price:dollars(menuPriceCents(item,on?'community':'standard'))}:l;}));}
 function clearProblem(k:string){setProblems(p=>{if(!p[k])return p;const c={...p};delete c[k];if(!Object.keys(c).length)setError('');return c;});}
 function field(k:keyof typeof blankClient,label:string,props:React.InputHTMLAttributes<HTMLInputElement>={}){
  return <label className={'ne-field'+(problems[k]?' is-bad':'')}><span>{label}</span><input value={form[k]} onChange={e=>{setForm(f=>({...f,[k]:e.target.value}));clearProblem(k);if(k==='email')clearProblem('phone');}} aria-invalid={problems[k]?true:undefined} {...props}/>{problems[k]&&<em>{problems[k]}</em>}</label>;
 }

 function check(send:boolean){
  const p:Record<string,string>={};
  if(mode==='search')p.client='Pick a client or add a new one.';
  if(mode==='new'){
   if(form.name.trim().length<2)p.name='Enter the client’s name.';
   if(!form.phone.trim()&&!form.email.trim())p.phone='Enter a phone number or email.';
   if(form.email.trim()&&!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(form.email.trim()))p.email='Check the email address.';
   if(form.street.trim().length<2)p.street='Enter the street address.';
   if(form.city.trim().length<2)p.city='Enter the city.';
   if(form.state.trim().length<2)p.state='Enter the state.';
   if(!/^\d{5}(-\d{4})?$/.test(form.postalCode.trim()))p.postalCode='Enter the 5-digit ZIP.';
  }
  if(mode==='picked'&&picked){
   if(!picked.street&&(form.street.trim().length<2||form.city.trim().length<2))p.street='Add the street and city for this client.';
   if(send&&!picked.email&&!form.email.trim())p.email='Add an email to send, or tap Save.';
   if(form.email.trim()&&!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(form.email.trim()))p.email='Check the email address.';
  }
  if(mode==='new'&&send&&!form.email.trim())p.email='Add an email to send, or tap Save.';
  if(!lines.length)p.lines='Add at least one service.';
  lines.forEach((l,i)=>{if(l.description.trim().length<2)p['line-'+l.key]='Describe this item.';else if(priced[i]===null)p['line-'+l.key]='Enter a price.';});
  return p;
 }

 async function submit(send:boolean){
  const found=check(send);setProblems(found);setError('');
  if(Object.keys(found).length){setError('Fix the items marked in red.');sheet.current?.querySelector<HTMLElement>('.is-bad input,.is-bad textarea,.ne-alert-inline')?.scrollIntoView({block:'center',behavior:'smooth'});return;}
  const firstService=lines.find(l=>l.service)?.service;
  const service=catalog.find(c=>c.name===firstService)||catalog.find(c=>/something else/i.test(c.name))||catalog[0];
  if(!service&&!fr){setError('Services are still loading. Try again in a moment.');return;}
  const minutes=Math.min(1440,Math.max(1,lines.reduce((s,l)=>s+l.minutes,0)||60));
  const docLines=lines.map((l,i)=>({description:l.description.trim(),cents:priced[i]!}));
  const document={title:(title??autoTitle).trim()||autoTitle,services:labels,lines:docLines,conditions:(conditions??autoConditions).trim(),paymentTerms:payment.trim(),validDays:days??validDaysFor(labels)};
  const client=mode==='new'?{...form,name:form.name.trim(),phone:form.phone.trim(),email:form.email.trim(),street:form.street.trim(),city:tidyCity(form.city),state:tidyState(form.state),postalCode:form.postalCode.trim()}
   :{...(form.email.trim()?{email:form.email.trim()}:{}),...(!picked?.street?{street:form.street.trim(),city:tidyCity(form.city),state:tidyState(form.state)||'IL',postalCode:form.postalCode.trim()}:{})};
  if(mailOn){const bad:Record<string,string>={};if(mail.street.trim().length<2)bad.mailStreet='Enter the mailing street.';if(mail.city.trim().length<2)bad.mailCity='Enter the mailing city.';if(mail.postalCode.trim()&&!/^\d{5}(-\d{4})?$/.test(mail.postalCode.trim()))bad.mailZip='Enter the 5-digit ZIP.';
   if(Object.keys(bad).length){setProblems(p=>({...p,...bad}));setError('Check the mailing address.');return;}}
  const mailing=mailOn?{street:mail.street.trim(),city:tidyCity(mail.city),state:tidyState(mail.state)||'IL',postalCode:mail.postalCode.trim()}:undefined;
  const body={organization,...(fr?{requestId:fr.id,revision:fr.revision}:{serviceId:service!.id}),minutes,send,document,...(mode==='picked'&&picked?{customerId:picked.id}:{}),...(Object.keys(client).length?{client}:{}),...(mailing?{mailing}:{})};
  const fingerprint=JSON.stringify(body);if(attempt.current?.fingerprint!==fingerprint)attempt.current={fingerprint,key:crypto.randomUUID()+(send?'-send':'-save')};
  setBusy(send?'send':'save');
  try{
   const r=await sessionFetch('/api/estimate-new',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,key:attempt.current.key})});
   const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'The estimate wasn’t saved. Try again.');
   setDone({request:d.estimate.request,sent:Boolean(d.estimate.sent),recipient:d.estimate.recipient||null,name:mode==='new'?form.name.trim():picked?.name||''});
  }catch(e){setError(e instanceof Error?e.message:'The estimate wasn’t saved. Try again.');}finally{setBusy(null);}
 }

 if(done)return <div className="ne-backdrop" role="dialog" aria-modal="true" aria-label="Estimate saved"><div className="ne-sheet ne-done" ref={sheet} tabIndex={-1}>
  <div className="ne-done-mark" aria-hidden="true">✓</div>
  <h2>{done.sent?'Estimate sent':'Estimate saved'}</h2>
  <p>{done.sent?<>On its way to <strong>{done.recipient}</strong>. You’ll get an email when {done.name.split(' ')[0]||'they'} approve{done.name?'s':''}.</>:<>{done.name}’s estimate is saved. Send it any time from the request.</>}</p>
  <div className="ne-done-actions"><button type="button" className="secondary" onClick={()=>{onOpenRequest(done.request);onClose();}}>Open estimate</button><button type="button" onClick={onClose}>Done</button></div>
 </div></div>;

 return <div className="ne-backdrop" role="dialog" aria-modal="true" aria-labelledby="ne-title" onKeyDown={e=>{if(e.key==='Escape'&&!busy)onClose();}}>
  <div className="ne-sheet" ref={sheet} tabIndex={-1}>
   <header className="ne-head"><div><p className="ne-kicker">Your Neighborhood Service Guy</p><h2 id="ne-title">New estimate</h2></div><button type="button" className="ne-close" aria-label="Close" disabled={Boolean(busy)} onClick={onClose}>×</button></header>
   <div className="ne-body">
    <section className="ne-card" aria-labelledby="ne-client"><h3 id="ne-client">Client</h3>
     {mode==='search'&&<>
      <label className="ne-search"><span className="sr-only">Search clients</span><input autoFocus value={query} onChange={e=>{setQuery(e.target.value);clearProblem('client');}} placeholder="Search name, phone or street"/></label>
      <ul className="ne-results" aria-busy={searching}>{clients.map(c=><li key={c.id}><button type="button" onClick={()=>{setPicked(c);setMode('picked');setForm(blankClient);clearProblem('client');}}><strong>{c.name}</strong><span>{[c.street,c.city].filter(Boolean).join(', ')||'No address yet'}{c.phone?` · ${c.phone}`:''}</span></button></li>)}
       {!searching&&!clients.length&&<li className="ne-empty">{query?'No clients match. Add them as new.':'No clients yet.'}</li>}</ul>
      <button type="button" className="ne-add" onClick={()=>{setMode('new');setForm({...blankClient,name:/\d/.test(query)?'':query});clearProblem('client');}}>+ New client</button>
      {problems.client&&<p className="ne-alert-inline">{problems.client}</p>}
     </>}
     {mode==='new'&&<div className="ne-grid">
      {field('name','Name',{autoComplete:'name',maxLength:160,autoFocus:true})}
      {field('phone','Phone',{type:'tel',inputMode:'tel',autoComplete:'tel',maxLength:35})}
      {field('email','Email',{type:'email',inputMode:'email',autoComplete:'email',maxLength:254})}
      {field('street','Street address',{autoComplete:'street-address',maxLength:200})}
      <div className="ne-row3">{field('city','City',{autoComplete:'address-level2',maxLength:80})}{field('state','State',{autoComplete:'address-level1',maxLength:80})}{field('postalCode','ZIP',{inputMode:'numeric',autoComplete:'postal-code',maxLength:10})}</div>
      {!fr&&<button type="button" className="ne-link" onClick={()=>{setMode('search');setProblems({});}}>Pick an existing client instead</button>}
     </div>}
     {mode==='picked'&&picked&&<div className="ne-picked">
      <div className="ne-avatar" aria-hidden="true">{picked.name.split(/\s+/).map(w=>w[0]).slice(0,2).join('').toUpperCase()}</div>
      <div className="ne-picked-text"><strong>{picked.name}</strong><span>{picked.street?[picked.street,picked.city,[picked.state,picked.postalCode].filter(Boolean).join(' ')].filter(Boolean).join(', '):'No address on file'}</span><span>{[picked.phone,picked.email].filter(Boolean).join(' · ')||'No contact on file'}</span></div>
      {!fr&&<button type="button" className="ne-link" onClick={()=>{setPicked(null);setMode('search');setProblems({});}}>Change</button>}
      {(!picked.email||!picked.street)&&<div className="ne-grid ne-missing">
       {!picked.email&&field('email','Email (to send the estimate)',{type:'email',inputMode:'email',maxLength:254})}
       {!picked.street&&<>{field('street','Street address',{maxLength:200})}<div className="ne-row3">{field('city','City',{maxLength:80})}{field('state','State',{maxLength:80})}{field('postalCode','ZIP',{inputMode:'numeric',maxLength:10})}</div></>}
      </div>}
     </div>}
     {mode!=='search'&&<div className="ne-mailing">
      <label className="ne-switch"><input type="checkbox" checked={mailOn} onChange={e=>setMailOn(e.target.checked)}/><span>Mail &amp; bill to a different address <small>(landlord or owner who lives elsewhere)</small></span></label>
      {mailOn&&<div className="ne-grid">
       <label className={'ne-field'+(problems.mailStreet?' is-bad':'')}><span>Mailing street</span><input value={mail.street} maxLength={200} autoComplete="billing street-address" onChange={e=>{setMail(m=>({...m,street:e.target.value}));clearProblem('mailStreet');}}/>{problems.mailStreet&&<em>{problems.mailStreet}</em>}</label>
       <div className="ne-row3">
        <label className={'ne-field'+(problems.mailCity?' is-bad':'')}><span>City</span><input value={mail.city} maxLength={80} autoComplete="billing address-level2" onChange={e=>{setMail(m=>({...m,city:e.target.value}));clearProblem('mailCity');}}/>{problems.mailCity&&<em>{problems.mailCity}</em>}</label>
        <label className="ne-field"><span>State</span><input value={mail.state} maxLength={80} autoComplete="billing address-level1" onChange={e=>setMail(m=>({...m,state:e.target.value}))}/></label>
        <label className={'ne-field'+(problems.mailZip?' is-bad':'')}><span>ZIP</span><input value={mail.postalCode} inputMode="numeric" maxLength={10} autoComplete="billing postal-code" onChange={e=>{setMail(m=>({...m,postalCode:e.target.value}));clearProblem('mailZip');}}/>{problems.mailZip&&<em>{problems.mailZip}</em>}</label>
       </div>
       <p className="ne-note">The work address above stays the service location. Estimates and invoices show both.</p>
      </div>}
     </div>}
    </section>

    <section className="ne-card" aria-labelledby="ne-services"><h3 id="ne-services">Services</h3>
     {lines.length>0&&<ul className="ne-lines">{lines.map(l=><li key={l.key} className={problems['line-'+l.key]?'is-bad':undefined}>
      <label className="ne-line-desc"><span className="sr-only">Description</span><input value={l.description} maxLength={200} placeholder="What you’ll do" onChange={e=>update(l.key,{description:e.target.value})}/></label>
      <label className="ne-line-price"><span className="sr-only">Price</span><span aria-hidden="true">$</span><input type="text" value={l.price} inputMode="decimal" autoComplete="off" enterKeyHint="done" placeholder={editing?.key===l.key&&editing.prior?editing.prior:'0.00'} onFocus={()=>{setEditing({key:l.key,prior:l.price});update(l.key,{price:''});}} onChange={e=>update(l.key,{price:e.target.value})} onBlur={()=>{const prior=editing?.key===l.key?editing.prior:'';setEditing(null);const c=toCents(l.price);if(!l.price.trim()&&prior)update(l.key,{price:prior});else if(c!==null)update(l.key,{price:dollars(c)});}}/></label>
      <button type="button" className="ne-remove" aria-label={'Remove '+(l.description||'item')} onClick={()=>setLines(ls=>ls.filter(x=>x.key!==l.key))}>×</button>
      {l.service&&<small>{serviceLabel(l.service)}{l.method==='hourly'?' · billed on actual time':''}</small>}
      {problems['line-'+l.key]&&<em>{problems['line-'+l.key]}</em>}
     </li>)}</ul>}
     {!picker&&<button type="button" className="ne-add" onClick={()=>setPicker(true)}>+ Add service</button>}
     {problems.lines&&<p className="ne-alert-inline">{problems.lines}</p>}
     {picker&&<div className="ne-picker">
      <div className="ne-picker-top"><input autoFocus value={menuQuery} onChange={e=>setMenuQuery(e.target.value)} placeholder="Search your job menu" aria-label="Search your job menu"/><button type="button" className="ne-link" onClick={()=>{setPicker(false);setMenuQuery('');}}>Cancel</button></div>
      <div className="ne-picker-list">{filteredMenu.map(g=><div key={g.group}><p className="ne-group">{serviceLabel(g.group)}</p>{g.items.map(item=><button type="button" key={item.id} className="ne-item" onClick={()=>addItem(item)}><span>{item.name}</span><strong>{money(menuPriceCents(item,community?'community':'standard'))}{item.method==='flat'&&/snow|mow/i.test(item.service+item.name)?'/visit':''}</strong></button>)}</div>)}
       <button type="button" className="ne-item ne-custom" onClick={addCustom}><span>{menuQuery.trim()?`Custom: “${menuQuery.trim()}”`:'Custom item'}</span><strong>Set price</strong></button></div>
     </div>}
     {timed.length>0&&!hasMinimum&&timedCents<minimumCents&&<button type="button" className="ne-hint" onClick={addMinimum}>Add the {liveDefaultRates.minimumMinutes/60}-hour visit minimum (+{money(minimumCents-timedCents)})</button>}
     {timed.length>0&&<label className="ne-switch"><input type="checkbox" checked={community} onChange={e=>toggleCommunity(e.target.checked)}/><span>Community Rate ({money(liveDefaultRates.communityCents)}/hr)</span></label>}
     <div className="ne-total"><span>Total</span><strong>{money(total)}</strong></div>
    </section>

    <section className="ne-card ne-terms"><button type="button" className="ne-terms-toggle" aria-expanded={termsOpen} onClick={()=>setTermsOpen(o=>!o)}><span><strong>Title, terms and payment</strong><small>{(title??autoTitle)} · Zelle, cash · good for {days} days</small></span><span aria-hidden="true">{termsOpen?'−':'+'}</span></button>
     {termsOpen&&<div className="ne-grid">
      <label className="ne-field"><span>Estimate title</span><input value={title??autoTitle} maxLength={120} onChange={e=>setTitle(e.target.value)}/></label>
      <label className="ne-field"><span>Conditions</span><textarea rows={7} maxLength={4000} value={conditions??autoConditions} onChange={e=>setConditions(e.target.value)}/></label>
      <label className="ne-field"><span>Payment</span><textarea rows={3} maxLength={1000} value={payment} onChange={e=>setPayment(e.target.value)}/></label>
      <label className="ne-field ne-days"><span>Good for (days)</span><input type="number" min={1} max={180} value={days??validDaysFor(labels)} onChange={e=>setDays(Math.max(1,Math.min(180,Math.round(Number(e.target.value)||30))))}/></label>
     </div>}
    </section>
   </div>
   <footer className="ne-foot">{error&&<p role="alert" className="ne-error">{error}</p>}<div className="ne-foot-actions"><button type="button" className="secondary" disabled={Boolean(busy)} onClick={()=>void submit(false)}>{busy==='save'?'Saving…':'Save'}</button><button type="button" disabled={Boolean(busy)} onClick={()=>void submit(true)}>{busy==='send'?'Sending…':`Send estimate${total?` · ${money(total)}`:''}`}</button></div></footer>
  </div>
 </div>;
}
