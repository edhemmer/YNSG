import {NextResponse} from 'next/server';
import {z} from 'zod';
import {authenticated,sameOrigin,failure} from '../../../lib/session';
import {serverDatabase} from '../../../lib/google-server';
import {readSnowForecast} from '../../../lib/snow-watch';
export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store'};
const STALE_MS=90*60*1000;
// Owner view: forecast plus on-call snow clients. Refreshes a stale forecast on open (free NWS data, no email).
export async function GET(request:Request){try{
 const organization=z.uuid().parse(new URL(request.url).searchParams.get('organization'));
 const {db}=await authenticated();
 let r=await db.rpc('snow_watch',{p_org:organization});if(r.error)throw r.error;
 const checked=Date.parse(r.data?.checkedAt||'');
 if(!Number.isFinite(checked)||Date.now()-checked>STALE_MS){
  try{const forecast=await readSnowForecast();const stored=await serverDatabase().rpc('record_snow_forecast',{p_org:organization,p_forecast:forecast});if(!stored.error){r=await db.rpc('snow_watch',{p_org:organization});if(r.error)throw r.error;}}catch{/* keep the last forecast */}
 }
 return NextResponse.json(r.data,{headers});
}catch(e){return failure(e)}}
const toggle=z.object({organization:z.uuid(),job:z.uuid(),date:z.iso.date(),cleared:z.boolean()}).strict();
// Owner taps Cleared (or undoes it) for one on-call client.
export async function POST(request:Request){
 if(!sameOrigin(request))return NextResponse.json({error:'Request not accepted.'},{status:403,headers});
 try{
  const parsed=toggle.safeParse(await request.json());if(!parsed.success)return NextResponse.json({error:'Check the visit.'},{status:400,headers});
  const v=parsed.data,{db}=await authenticated();
  const r=await db.rpc('set_snow_cleared',{p_org:v.organization,p_job:v.job,p_on:v.date,p_cleared:v.cleared});
  if(r.error)return NextResponse.json({error:r.error.message==='NOT_FOUND'?'That client is no longer on call.':'The visit wasn’t saved. Try again.'},{status:r.error.message==='NOT_FOUND'?404:503,headers});
  return NextResponse.json({clients:r.data},{headers});
 }catch(e){return failure(e)}
}
