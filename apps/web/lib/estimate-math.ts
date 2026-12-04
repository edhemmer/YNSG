// Pure estimate math shared by the owner estimate builder and tests.
import {hourlyCharge} from './invoice-billing.ts';
import {invoiceChargeCents} from './invoice-charge.ts';
import {workName} from './estimate-from-request.ts';
import {menuItemFor,plannedBillMinutes,menuPriceCents} from './job-menu.ts';
const dollars=(c:number)=>(c/100).toFixed(2);
let seq=0;export const newLineKey=()=>'line-'+(++seq);
const nextKey=newLineKey;
export type EstimateLine={key:string;description:string;method:'hours'|'price';minutes:number;price:string};
/** totalCents is null when the company rate is unknown: the server then prices hours at the saved rate. */
export type EstimateResult={scope:string;minutes:number;totalCents:number|null;calculatedCents:number;lines?:{description:string;cents:number|null}[];hourly?:boolean};
/** Customer estimate lines: per-line prices only when they add up exactly to the total (one person, no final override). */
export function customerLines(lines:EstimateLine[],calc:{cents:number[];minimumTopUpCents:number}|null,people:number,overridden:boolean,minimumMinutes:number){
 const priced=Boolean(calc)&&people===1&&!overridden;
 const out=lines.map((l,i)=>({description:l.description.trim(),cents:priced?calc!.cents[i]!:null}));
 if(calc&&calc.minimumTopUpCents>0)out.push({description:`Visit minimum (${minimumMinutes/60} hours)`,cents:priced?calc.minimumTopUpCents:null});
 return out;
}

export function startingLines(tasks:string[],community:boolean):EstimateLine[]{
 const names=tasks.map(workName).filter(Boolean);
 return (names.length?names:['Work requested']).slice(0,25).map(name=>{
  const item=menuItemFor(name);
  if(!item)return {key:nextKey(),description:name,method:'hours',minutes:60,price:''};
  const minutes=item.method==='flat'?item.minutes:plannedBillMinutes(item);
  return item.method==='flat'
   ?{key:nextKey(),description:item.name,method:'price',minutes,price:dollars(menuPriceCents(item,community?'community':'standard'))}
   :{key:nextKey(),description:item.name,method:'hours',minutes,price:''};
 });
}
export function lineCents(line:EstimateLine,rateCents:number):number|null{
 if(line.method==='price')return invoiceChargeCents(line.price);
 if(!Number.isInteger(line.minutes)||line.minutes<1||line.minutes>1440)return null;
 try{return hourlyCharge(line.minutes,rateCents);}catch{return null;}
}
/** Hours lines are lifted to the visit minimum when it is on; project-price lines are charged as entered. */
export function calculateEstimate(lines:EstimateLine[],rateCents:number,people:number,minimumMinutes:number,applyMinimum:boolean){
 const cents=lines.map(l=>lineCents(l,rateCents));
 if(cents.some(c=>c===null))return null;
 const hourLines=lines.filter(l=>l.method==='hours');
 const hourMinutes=hourLines.reduce((s,l)=>s+l.minutes,0);
 const hourCents=lines.reduce((s,l,i)=>s+(l.method==='hours'?cents[i]!:0),0);
 const priceCents=lines.reduce((s,l,i)=>s+(l.method==='price'?cents[i]!:0),0);
 const minimumCents=hourLines.length&&applyMinimum&&hourMinutes<minimumMinutes?hourlyCharge(minimumMinutes,rateCents):0;
 const labor=Math.max(hourCents,minimumCents)*people;
 return {cents:cents as number[],hourMinutes,minimumTopUpCents:Math.max(0,minimumCents-hourCents),totalCents:labor+priceCents};
}

