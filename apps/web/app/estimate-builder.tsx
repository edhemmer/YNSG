"use client";
// Owner estimate builder: one line per task, each priced by hours or as a project price,
// with the job menu as the starting point and full owner control of the final total.
import {useEffect,useMemo,useRef,useState} from 'react';
import {invoiceChargeCents} from '../lib/invoice-charge';
import {liveDefaultRates} from '../lib/job-menu';
import {calculateEstimate,customerLines,lineCents,startingLines,newLineKey,type EstimateLine,type EstimateResult} from '../lib/estimate-math';
export type {EstimateResult} from '../lib/estimate-math';
const money=(c:number)=>(c/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
const dollars=(c:number)=>(c/100).toFixed(2);

export default function EstimateBuilder({tasks,rateCents,community,people,minimumMinutes=liveDefaultRates.minimumMinutes,bookedMinutes=null,onChange}:{tasks:string[];rateCents:number|null;community:boolean;people:number;minimumMinutes?:number;bookedMinutes?:number|null;onChange:(r:EstimateResult|null,edited:boolean)=>void}){
 const [lines,setLines]=useState<EstimateLine[]>(()=>startingLines(tasks,community));
 const [applyMinimum,setApplyMinimum]=useState(true);
 const [finalTotal,setFinalTotal]=useState<string|null>(null);
 const [scope,setScope]=useState<string|null>(null);
 const rate=rateCents??liveDefaultRates.standardCents;
 const calc=useMemo(()=>calculateEstimate(lines,rate,people,minimumMinutes,applyMinimum),[lines,rate,people,minimumMinutes,applyMinimum]);
 const autoScope=lines.map(l=>'• '+l.description.trim()).join('\n');
 const scopeText=scope??autoScope;
 const minutes=Math.max(1,Math.min(1440,lines.reduce((s,l)=>s+(Number.isInteger(l.minutes)?l.minutes:0),0)));
 const overrideCents=finalTotal===null?null:invoiceChargeCents(finalTotal);
 const total=overrideCents??calc?.totalCents??null;
 const report=(nextLines=lines,nextTotal=finalTotal,nextScope=scope,nextMin=applyMinimum,edited=true)=>{
  const c=calculateEstimate(nextLines,rate,people,minimumMinutes,nextMin);
  const override=nextTotal===null?null:invoiceChargeCents(nextTotal);
  const t=override??c?.totalCents??null;
  const s=(nextScope??nextLines.map(l=>'• '+l.description.trim()).join('\n')).trim();
  const m=Math.max(1,Math.min(1440,nextLines.reduce((sum,l)=>sum+(Number.isInteger(l.minutes)?l.minutes:0),0)));
  const rateUnknown=rateCents===null&&override===null&&nextLines.some(l=>l.method==='hours');
  onChange(t===null||!c||s.length<10||nextLines.some(l=>l.description.trim().length<2)?null:{scope:s,minutes:m,totalCents:rateUnknown?null:t,calculatedCents:c.totalCents,lines:customerLines(nextLines,c,people,override!==null&&override!==c.totalCents,minimumMinutes),hourly:nextLines.some(l=>l.method==='hours')},edited);
 };
 const update=(next:EstimateLine[])=>{setLines(next);report(next);};
 const change=(i:number,patch:Partial<EstimateLine>)=>{
  const next=lines.map((l,j)=>{
   if(j!==i)return l;
   const merged={...l,...patch};
   // Switching to a project price starts from the current hourly amount.
   if(patch.method==='price'&&l.method==='hours'&&!l.price){const c=lineCents(l,rate);if(c!==null)merged.price=dollars(c);}
   return merged;
  });
  update(next);
 };
 // Re-report whenever the rate, Community choice or crew size changes the math.
 const latest=useRef(report);latest.current=report;
 useEffect(()=>{latest.current(undefined,undefined,undefined,undefined,false);},[rateCents,people,community]);

 return <div className="estimate-builder">
  {rateCents===null&&<p className="tiny" role="status">Your saved rates did not load. Hourly tasks will use your saved rate when you save; project prices and a typed total are used as entered.</p>}<p className="tiny">Started from your job menu. Change anything: time, project price, the minimum or the final total. Only the work list and total go to the customer.</p>
  {lines.map((l,i)=>{const c=calc?.cents[i]??lineCents(l,rate);return <fieldset key={l.key} className="estimate-line">
   <legend className="sr-only">Task {i+1}</legend>
   <label>Task<input maxLength={160} required value={l.description} onChange={e=>change(i,{description:e.target.value})}/></label>
   <div className="estimate-line-price">
    <div role="group" aria-label="How to price this task" className="segmented">
     <button type="button" aria-pressed={l.method==='hours'} onClick={()=>change(i,{method:'hours'})}>By the hour</button>
     <button type="button" aria-pressed={l.method==='price'} onClick={()=>change(i,{method:'price'})}>Project price</button>
    </div>
    {l.method==='hours'
     ?<label>Hours<input type="number" inputMode="decimal" min="0.25" max="24" step="0.25" value={l.minutes/60} onChange={e=>change(i,{minutes:Math.round(Number(e.target.value)*60)})}/></label>
     :<label>Price ($)<input inputMode="decimal" value={l.price} placeholder="0.00" onFocus={e=>e.currentTarget.select()} onChange={e=>change(i,{price:e.target.value.replace(/[^0-9.]/g,'')})}/></label>}
    <strong className="estimate-line-amount">{c===null?'—':money(c)}</strong>
   </div>
   {l.method==='price'&&<label className="tiny">Time to plan (hours)<input type="number" min="0.25" max="24" step="0.25" value={l.minutes/60} onChange={e=>change(i,{minutes:Math.round(Number(e.target.value)*60)})}/></label>}
   {lines.length>1&&<button type="button" className="link" onClick={()=>update(lines.filter((_,j)=>j!==i))}>Remove task</button>}
  </fieldset>;})}
  <button type="button" className="secondary" disabled={lines.length>=25} onClick={()=>update([...lines,{key:newLineKey(),description:'',method:'hours',minutes:60,price:''}])}>+ Add task</button>
  <label className="check"><input type="checkbox" checked={applyMinimum} onChange={e=>{setApplyMinimum(e.target.checked);report(lines,finalTotal,scope,e.target.checked);}}/>Apply the {minimumMinutes/60}-hour visit minimum to hourly tasks</label>
  {calc&&calc.minimumTopUpCents>0&&<p className="tiny">Visit minimum adds {money(calc.minimumTopUpCents*people)} ({calc.hourMinutes/60} of {minimumMinutes/60} hours booked).</p>}
  {bookedMinutes!==null&&minutes>bookedMinutes&&<p className="note" role="status">This plans {minutes/60} hours, but the booked visit is {bookedMinutes/60} hours. Lower the hours here, or you’ll be asked to lengthen the visit after saving.</p>}
  <div className="job-estimate-amount">
   <span>Calculated</span><strong>{calc?money(calc.totalCents):'Finish each task'}</strong><small>{minutes/60} hours planned{people>1?` · ${people} people`:''}</small>
  </div>
  <label>Your total for this estimate ($)<input inputMode="decimal" value={finalTotal??(calc?dollars(calc.totalCents):'')} onFocus={e=>e.currentTarget.select()} onChange={e=>{const v=e.target.value.replace(/[^0-9.]/g,'');setFinalTotal(v);report(lines,v,scope);}}/></label>
  {finalTotal!==null&&calc&&overrideCents!==calc.totalCents&&<p className="tiny">You set {overrideCents===null?'an invalid amount':money(overrideCents)} instead of the calculated {money(calc.totalCents)}. <button type="button" className="link" onClick={()=>{setFinalTotal(null);report(lines,null,scope);}}>Use calculated</button></p>}
  <details><summary>Work description the customer sees</summary><label>Work included<textarea minLength={10} maxLength={4500} value={scopeText} onChange={e=>{setScope(e.target.value);report(lines,finalTotal,e.target.value);}}/></label>{scope!==null&&<button type="button" className="link" onClick={()=>{setScope(null);report(lines,finalTotal,null);}}>Rebuild from tasks</button>}</details>
  {total===null&&<p role="status">Enter a time or price for every task.</p>}
 </div>;
}
