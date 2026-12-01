"use client";
import {Suspense,useEffect,useMemo,useState} from 'react';
import {useSearchParams} from 'next/navigation';
import {sessionFetch} from '../../lib/session-fetch';
import {jobMenu,liveDefaultRates,menuPriceCents,plannedBillMinutes,trailer,trailerLoads,loadPrice,landfill,specialItems,haulFeeCents,maxLoadLb,heavyDebrisMaxFraction,disposalFloorCents,type MenuItem,type Rates} from '../../lib/job-menu';

const money=(c:number)=>(c/100).toLocaleString('en-US',{style:'currency',currency:'USD',minimumFractionDigits:c%100?2:0});
const time=(min:number)=>min<60?`${min} min`:`${min/60} hr`;
const methodLabel:Record<MenuItem['method'],string>={flat:'Flat per visit',task:'Task price',hourly:'Hourly, actual time'};

function Menu(){
 const params=useSearchParams(),organization=params.get('organization')||'';
 const [rates,setRates]=useState<Rates>(liveDefaultRates),[source,setSource]=useState('Using saved defaults until your settings load.');
 const [query,setQuery]=useState(''),[program,setProgram]=useState<'standard'|'community'>('standard');
 useEffect(()=>{if(!organization)return;let live=true;void sessionFetch('/api/configuration?organization='+encodeURIComponent(organization),{cache:'no-store'}).then(async r=>{const d=await r.json();if(!r.ok)throw Error(d.error);const h=d?.configuration?.settings?.hourly;if(live&&h&&Number.isInteger(h.standardCents)&&Number.isInteger(h.communityCents)){setRates({standardCents:h.standardCents,communityCents:h.communityCents,minimumMinutes:h.minimumMinutes??120,incrementMinutes:h.incrementMinutes??30});setSource('Prices follow your saved hourly rates.');}}).catch(()=>{if(live)setSource('Settings could not load. Showing $70 standard / $45 Community.');});return()=>{live=false;};},[organization]);
 const groups=useMemo(()=>{const q=query.trim().toLowerCase();const items=q?jobMenu.filter(i=>(i.service+' '+i.name+' '+i.includes).toLowerCase().includes(q)):jobMenu;return [...new Set(items.map(i=>i.service))].map(service=>({service,items:items.filter(i=>i.service===service)}));},[query]);
 const rate=program==='community'?rates.communityCents:rates.standardCents;
 return <main id="main" className="task-time-report job-menu">
  <a href={'/owner'}>← Owner workspace</a>
  <p className="eyebrow">Private pricing guide</p>
  <h1>Job menu</h1>
  <p>Your normal price for each job. Customers never see this page. Use it to quote fast and stay consistent, then adjust any estimate or invoice as needed.</p>
  <div className="task-time-kpis">
   <p><strong>{money(rates.standardCents)}</strong><br/>Standard per hour</p>
   <p><strong>{money(rates.communityCents)}</strong><br/>Community Rate per hour</p>
   <p><strong>{time(rates.minimumMinutes)}</strong><br/>Visit minimum ({money(Math.round(rates.minimumMinutes*rate/60))})</p>
   <p><strong>1 hr</strong><br/>Base time per task</p>
  </div>
  <p className="tiny">{source} Tasks round up in {rates.incrementMinutes}-minute steps. The visit minimum applies to hands-on work; flat mowing and snow visits are charged as listed.</p>
  <div className="job-menu-controls">
   <label>Find a job<input type="search" value={query} placeholder="lock, grab bar, mulch…" onChange={e=>setQuery(e.target.value)}/></label>
   <div role="group" aria-label="Price program" className="segmented">
    <button type="button" aria-pressed={program==='standard'} onClick={()=>setProgram('standard')}>Standard</button>
    <button type="button" aria-pressed={program==='community'} onClick={()=>setProgram('community')}>Community Rate</button>
   </div>
  </div>
  {groups.map(g=><section key={g.service} className="job-menu-group" aria-label={g.service}>
   <h2>{g.service}</h2>
   {g.items.map(i=><article key={i.id} className="job-menu-item">
    <div className="job-menu-row"><h3>{i.name}</h3><strong>{money(menuPriceCents(i,program,rates))}{i.method==='hourly'?'+':''}</strong></div>
    <p className="job-menu-meta">{methodLabel[i.method]} · {i.method==='flat'?`about ${time(i.minutes)}`:i.method==='hourly'?`plan ${time(plannedBillMinutes(i,rates))}, then ${money(rate)}/hr`:`${time(plannedBillMinutes(i,rates))} planned`}</p>
    <p>{i.includes}</p>
    {i.watch&&<p className="tiny"><strong>Watch for:</strong> {i.watch}</p>}
   </article>)}
  </section>)}
  {(!query||'junk cleanout trailer haul dump load removal'.includes(query.trim().toLowerCase()))&&<section className="job-menu-group" aria-label="Junk removal by trailer load">
   <h2>Junk removal by trailer load</h2>
   <p>Your trailer is {trailer.lengthFt}×{trailer.widthFt}×{trailer.heightFt} ft, about {trailer.cubicYards} cubic yards. Price by how much of the trailer the job fills, not by room size. Confirm the fraction on site before loading.</p>
   <div className="task-time-table"><table><thead><tr><th scope="col">Load</th><th scope="col">Example</th><th scope="col">Loading</th><th scope="col">Haul</th><th scope="col">Dump fee</th><th scope="col">Total</th></tr></thead><tbody>
    {trailerLoads.map(l=>{const p=loadPrice(l.size,program,rates);return <tr key={l.size}><th scope="row">{l.label}<small>≈ {p.tons} ton</small></th><td data-label="Example">{l.example}</td><td data-label="Loading">{money(p.laborCents)}</td><td data-label="Haul">{money(p.haulCents)}</td><td data-label="Dump fee">{p.disposalCents===null?'Rate needed':money(p.disposalCents)}</td><td data-label="Total">{p.totalCents===null?money(p.beforeDisposalCents)+' + dump fee':money(p.totalCents)}</td></tr>;})}
   </tbody></table></div>
   <div className="task-time-mobile">{trailerLoads.map(l=>{const p=loadPrice(l.size,program,rates);return <article key={l.size}><h3>{l.label}</h3><p>{l.example}</p><dl><div><dt>Loading + haul</dt><dd>{money(p.beforeDisposalCents)}</dd></div><div><dt>Dump fee (≈ {p.tons} ton)</dt><dd>{p.disposalCents===null?'Rate needed':money(p.disposalCents)}</dd></div><div><dt>Total</dt><dd>{p.totalCents===null?money(p.beforeDisposalCents)+' + dump fee':money(p.totalCents)}</dd></div></dl></article>;})}</div>
   <p className="tiny">Haul fee {money(haulFeeCents)} covers fuel, tie-down and the landfill trip. Weight assumes mixed household junk (about 200 lb per cubic yard).</p>
   <aside className="note"><p><strong>Dump fee:</strong> {money(landfill.perTonCents??0)}/ton{landfill.confirmed?'':' (planning rate from area reports, set high so you never lose money)'}. The landfill charges a {money(landfill.minimumCents??0)} minimum per trip, so stack small pickups in the trailer and make one dump run; each job carries its weight share, at least {money(disposalFloorCents)}. {landfill.name}, {landfill.address}, {landfill.hours}. <a href={'tel:'+landfill.phone.replaceAll('-','')}>{landfill.phone}</a>.</p>{!landfill.confirmed&&<p className="tiny">On your first trip, ask the scale house for the self-haul per-ton rate and minimum and keep the ticket. Send me the numbers and every estimate will update.</p>}<p><strong>Weight limit: never over {maxLoadLb.toLocaleString()} lb a trip.</strong> Mixed household junk fills the trailer at about {Math.round(trailer.cubicYards*200).toLocaleString()} lb. Heavy debris (shingles, dirt, concrete, plaster) hits the limit at about {heavyDebrisMaxFraction()===0.25?'1/4':heavyDebrisMaxFraction()} of the trailer, so price heavy jobs as more trips.</p></aside>
   <details className="task-methodology"><summary>Items that never go in a regular load</summary><ul>{specialItems.map(s=><li key={s.name}><strong>{s.name}:</strong> {s.note}</li>)}</ul></details>
  </section>}
 </main>;
}
export default function Page(){return <Suspense fallback={<main id="main">Loading job menu…</main>}><Menu/></Suspense>;}
