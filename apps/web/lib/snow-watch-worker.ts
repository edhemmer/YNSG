// Hourly snow watch: refresh the free NWS forecast and email the owner once per storm with the on-call list.
import {readSnowForecast,type SnowForecast} from './snow-watch.ts';
import {emailLayout,emailEscape,emailParagraph,emailButton,emailCallout,YNSG_EMAIL_IDENTITY} from '../../../lib/email-layout.js';
import type {BusinessMessage} from './transactional-mail-message.ts';
import {businessIdentity} from '../../../lib/business-identity.js';
type Db={rpc:(name:string,args:Record<string,unknown>)=>PromiseLike<{data:any;error:unknown}>};
type Send=(org:string,id:string,message:BusinessMessage)=>Promise<string>;
export type OnCall={job:string;name:string;address:string;phone:string|null;perVisitCents:number;lastCleared:string|null};
const money=(c:number)=>(c/100).toLocaleString('en-US',{style:'currency',currency:'USD'});

export function snowAlertMessage(f:SnowForecast,clients:OnCall[],to:string,appUrl:string,company='Your Neighborhood Service Guy'):BusinessMessage{
 const identity={...YNSG_EMAIL_IDENTITY,audience:'owner' as const};
 const days=f.days.map(d=>`${d.label}: ${d.inches>0?d.inches+' in.':'none'}${d.chance!==null?` (${d.chance}% chance)`:''}${d.summary?` · ${d.summary}`:''}`);
 const rows=clients.map(c=>`<tr><td style="padding:10px 0;border-bottom:1px solid #d6dfd7"><strong>${emailEscape(c.name)}</strong><br><span style="color:#52636c">${emailEscape(c.address)}${c.phone?` · ${emailEscape(c.phone)}`:''}</span></td><td style="padding:10px 0 10px 12px;border-bottom:1px solid #d6dfd7;text-align:right;white-space:nowrap">${money(c.perVisitCents)}/visit</td></tr>`).join('');
 const total=clients.reduce((s,c)=>s+c.perVisitCents,0);
 const subject=`${f.level==='likely'?'Snow coming':'Snow possible'}: ${clients.length} on-call client${clients.length===1?'':'s'}`;
 const html=emailLayout(company,subject,f.headline,
  emailCallout(f.level==='likely'?'Plan your route':'Heads up',`${f.headline}\n${days.join('\n')}`,f.level==='likely'?'gold':'navy')
  +`<table role="presentation" width="100%" style="border-collapse:collapse;margin:8px 0 6px">${rows}</table>`
  +emailParagraph(`${clients.length} on-call client${clients.length===1?'':'s'} · ${money(total)} per full round.`)
  +emailButton('Open snow watch',appUrl)+emailParagraph('Forecast from the National Weather Service. You will get one email per storm.'),identity);
 const body=[f.headline,...days,'',...clients.map(c=>`${c.name} · ${c.address}${c.phone?` · ${c.phone}`:''} · ${money(c.perVisitCents)}/visit`),'',`Open snow watch: ${appUrl}`].join('\n');
 return {to,subject,body,html,replyTo:businessIdentity.email};
}

export async function runSnowWatch(org:string,db:Db,send:Send,appOrigin:string,fetcher:typeof fetch=fetch,now=new Date()){
 const forecast=await readSnowForecast(fetcher,now);
 const r=await db.rpc('record_snow_forecast',{p_org:org,p_forecast:forecast});if(r.error)throw Error('SNOW_WATCH_STORE_FAILED');
 const {notify,to,company,clients}=r.data||{};
 if(!notify||!forecast.stormKey||typeof to!=='string'||!to.includes('@'))return {level:forecast.level,emailed:false};
 await send(org,'snow-watch-'+forecast.stormKey,snowAlertMessage(forecast,clients||[],to,appOrigin.replace(/\/$/,'')+'/?section=Dashboard#snow-watch',company||undefined));
 const m=await db.rpc('mark_snow_notified',{p_org:org,p_key:forecast.stormKey});if(m.error)throw Error('SNOW_WATCH_STORE_FAILED');
 return {level:forecast.level,emailed:true};
}
