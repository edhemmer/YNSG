// Snow watch: read the free National Weather Service forecast for the service area and decide whether
// on-call snow clients need to be in front of the owner. Read-only public data; no API key, no cost.
import {RADIUS_CENTER} from './service-radius.ts';

export type SnowDay={date:string;label:string;inches:number;chance:number|null;summary:string};
export type SnowForecast={issuedAt:string;checkedAt:string;days:SnowDay[];level:'none'|'possible'|'likely';headline:string;stormKey:string|null};

const UA={Accept:'application/geo+json','User-Agent':'YNSG-snow-watch/1.0 (https://yourneighborhoodserviceguy.com)'};
const centralDate=(at:Date)=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit'}).format(at);
const dayLabel=(date:string,today:string,tomorrow:string)=>date===today?'Today':date===tomorrow?'Tomorrow':new Intl.DateTimeFormat('en-US',{timeZone:'UTC',weekday:'long'}).format(new Date(date+'T12:00:00Z'));
const snowy=/snow|flurr|wintry|sleet|blizzard/i;
/** Trigger depth: Ed's snow estimate starts service at 2 inches. */
export const SNOW_TRIGGER_INCHES=2;
/** Heads-up depth: anything at or above this (or a strong chance of snow) puts on-call clients in front of him. */
export const SNOW_HEADS_UP_INCHES=0.5;

function hours(duration:string){const m=/^P(?:(\d+)D)?(?:T(?:(\d+)H)?)?$/.exec(duration);if(!m)return null;return Number(m[1]||0)*24+Number(m[2]||0);}

/** Pure summary of NWS gridpoint snowfall + 12-hour forecast periods into the next 3 Central-time days. */
export function summarizeSnow(grid:unknown,forecast:unknown,now=new Date()):SnowForecast{
 const g=grid as {properties?:{updateTime?:string;snowfallAmount?:{uom?:string;values?:{validTime:string;value:number|null}[]}}};
 const f=forecast as {properties?:{periods?:{startTime:string;name:string;shortForecast:string;probabilityOfPrecipitation?:{value:number|null}}[]}};
 const values=g?.properties?.snowfallAmount?.values,periods=f?.properties?.periods;
 if(!Array.isArray(values)||!Array.isArray(periods)||values.length>2000||periods.length>40)throw Error('WEATHER_UNAVAILABLE');
 const uom=g.properties!.snowfallAmount!.uom||'wmoUnit:mm',toInches=uom.endsWith(':m')?39.3701:uom.endsWith(':mm')?1/25.4:uom.endsWith(':cm')?1/2.54:null;
 if(toInches===null)throw Error('WEATHER_UNAVAILABLE');
 const today=centralDate(now),tomorrow=centralDate(new Date(now.getTime()+86400000)),dates=[0,1,2].map(d=>centralDate(new Date(now.getTime()+d*86400000)));
 const inches:Record<string,number>=Object.fromEntries(dates.map(d=>[d,0]));
 for(const v of values){
  if(typeof v?.validTime!=='string'||typeof v.value!=='number'||!Number.isFinite(v.value)||v.value<=0)continue;
  const [start,dur]=v.validTime.split('/'),h=hours(dur||''),t=Date.parse(start||'');if(!h||!Number.isFinite(t))continue;
  // Spread each period's snowfall evenly over its hours so storms crossing midnight land on both days.
  for(let i=0;i<h;i++){const d=centralDate(new Date(t+i*3600000+1800000));if(d in inches)inches[d]=(inches[d]??0)+v.value*toInches/h;}
 }
 const days:SnowDay[]=dates.map(date=>{
  const ps=periods.filter(p=>typeof p?.startTime==='string'&&centralDate(new Date(p.startTime))===date);
  const snowPs=ps.filter(p=>snowy.test(String(p.shortForecast||'')));
  const chance=snowPs.length?Math.max(...snowPs.map(p=>typeof p.probabilityOfPrecipitation?.value==='number'?p.probabilityOfPrecipitation.value:0)):null;
  const summary=(snowPs[0]||ps[0])?.shortForecast?.slice(0,120)||'';
  return {date,label:dayLabel(date,today,tomorrow),inches:Math.round((inches[date]??0)*10)/10,chance,summary};
 });
 const heavy=days.find(d=>d.inches>=SNOW_TRIGGER_INCHES);
 const watch=days.find(d=>d.inches>=SNOW_HEADS_UP_INCHES||(d.chance??0)>=50);
 const level=heavy?'likely':watch?'possible':'none';
 const pick=heavy||watch;
 const range=(n:number)=>n<1?'under 1 in.':`about ${Math.round(n)} in.`;
 const headline=!pick?'No snow expected in the next 3 days.':heavy?`Snow ${heavy.label.toLowerCase()==='today'?'today':heavy.label.toLowerCase()==='tomorrow'?'tomorrow':'on '+heavy.label}: ${range(heavy.inches)} Your 2-inch trigger is likely.`
  :`Snow possible ${pick.label.toLowerCase()==='today'?'today':pick.label.toLowerCase()==='tomorrow'?'tomorrow':'on '+pick.label}: ${pick.inches>0?range(pick.inches):'light'}${pick.chance?`, ${pick.chance}% chance`:''}.`;
 const issued=g.properties!.updateTime&&Number.isFinite(Date.parse(g.properties!.updateTime))?new Date(g.properties!.updateTime).toISOString():now.toISOString();
 return {issuedAt:issued,checkedAt:now.toISOString(),days,level,headline,stormKey:pick?`${pick.date}:${level}`:null};
}

async function getJson(url:string,send:typeof fetch){
 const r=await send(url,{headers:UA,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(9000)});
 if(!r.ok)throw Error('WEATHER_UNAVAILABLE');const text=await r.text();if(text.length>3000000)throw Error('WEATHER_UNAVAILABLE');return JSON.parse(text);
}
export async function readSnowForecast(send:typeof fetch=fetch,now=new Date(),at={lat:RADIUS_CENTER.latitude,lng:RADIUS_CENTER.longitude}):Promise<SnowForecast>{
 const point=await getJson(`https://api.weather.gov/points/${at.lat.toFixed(4)},${at.lng.toFixed(4)}`,send);
 const gridUrl=point?.properties?.forecastGridData,forecastUrl=point?.properties?.forecast;
 const ok=/^https:\/\/api\.weather\.gov\/gridpoints\/[A-Z]{3}\/\d{1,4},\d{1,4}(\/forecast)?$/;
 if(typeof gridUrl!=='string'||typeof forecastUrl!=='string'||!ok.test(gridUrl)||!ok.test(forecastUrl))throw Error('WEATHER_UNAVAILABLE');
 const [grid,forecast]=await Promise.all([getJson(gridUrl,send),getJson(forecastUrl,send)]);
 return summarizeSnow(grid,forecast,now);
}
