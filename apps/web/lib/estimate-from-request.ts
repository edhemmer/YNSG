// Turn what a request asked for into estimate lines: matching job-menu items come priced; anything else is a line to price.
import {jobMenu,menuPriceCents,type MenuItem} from './job-menu.ts';
export type EstimateLine={key:string;menuId?:string;service?:string;method?:MenuItem['method'];description:string;price:string;minutes:number};
const dollars=(c:number)=>(c/100).toFixed(2);
const norm=(v:string)=>v.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
/** The placeholder note "Snow clearing estimate requested[: note]" names the request, not the work: show "Snow clearing[ — note]". */
export function workName(task:string){const t=task.trim();const m=/^(.+?) estimate requested(?::\s*(.*))?$/is.exec(t);if(!m)return t;const note=(m[2]||'').trim();const work=m[1]!.trim();return (note?`${work} — ${note}`:/snow/i.test(work)?`${work}, per visit`:work).slice(0,200);}
/** Match a requested task to a job-menu item in the same service; otherwise it becomes an item to price. */
export function linesFromRequest(services:{service:string;task:string}[]):EstimateLine[]{
 const out:EstimateLine[]=[];
 for(const {service,task:asked} of services){
  const task=workName(asked||'');
  const t=norm(task||''),group=jobMenu.filter(i=>norm(i.service)===norm(service));
  const item=t?group.find(i=>norm(i.name)===t)||group.find(i=>norm(i.name).includes(t)||t.includes(norm(i.name))):group.length===1?group[0]:undefined;
  if(item)out.push({key:crypto.randomUUID(),menuId:item.id,service:item.service,method:item.method,description:item.name,price:dollars(menuPriceCents(item,'standard')),minutes:item.minutes});
  else if(task.trim().length>=2)out.push({key:crypto.randomUUID(),...(service?{service}:{}),description:task.trim().slice(0,200),price:'',minutes:60});
 }
 return out;
}
