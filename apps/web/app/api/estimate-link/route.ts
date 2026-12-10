import {NextResponse} from 'next/server';
import {z} from 'zod';
import {serverDatabase} from '../../../lib/google-server';
import {hash} from '../../../lib/google-core';
import {sameOrigin} from '../../../lib/session';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'};
const token=z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const command=z.discriminatedUnion('operation',[
 z.object({operation:z.literal('open'),token}).strict(),
 z.object({operation:z.literal('approve'),token,name:z.string().trim().min(2).max(120).regex(/^[^\x00-\x1f\x7f<>]*$/),key:z.string().min(16).max(128)}).strict(),
 z.object({operation:z.literal('decline'),token,reason:z.string().trim().max(500).regex(/^[^<>\x00-\x08\x0b\x0c\x0e-\x1f\x7f]*$/),key:z.string().min(16).max(128)}).strict(),
]);
const messages:Record<string,[number,string]>={
 LINK_UNAVAILABLE:[401,'This estimate link has expired or was replaced by a newer estimate. Please call us for a fresh copy.'],
 TRY_LATER:[429,'Please wait a minute before trying again.'],
 VALIDATION:[400,'Please check what you typed and try again.'],
 IDEMPOTENCY_CONFLICT:[409,'Refresh the page and try again.'],
 ALREADY_APPROVED:[409,'This estimate was already approved. Please call us if your plans changed.'],
};
export function GET(){return NextResponse.json({error:'Open the estimate link from your email.'},{status:405,headers:{...headers,Allow:'POST'}});}
// Public customer endpoint: the bearer token from the email fragment is the only grant, checked in Postgres.
export async function POST(request:Request){
 if(!sameOrigin(request))return NextResponse.json({error:'Request not accepted.'},{status:403,headers});
 try{
  const text=await request.text();if(Buffer.byteLength(text)>4000)return NextResponse.json({error:'Request too large.'},{status:413,headers});
  const parsed=command.safeParse(JSON.parse(text));
  if(!parsed.success)return NextResponse.json({error:messages.VALIDATION![1]},{status:400,headers});
  const c=parsed.data,db=serverDatabase(),tokenHash=hash(c.token);
  const result=c.operation==='approve'?await db.rpc('approve_estimate_link',{p_hash:tokenHash,p_name:c.name,p_key:c.key})
   :c.operation==='decline'?await db.rpc('decline_estimate_link',{p_hash:tokenHash,p_reason:c.reason,p_key:c.key})
   :await db.rpc('estimate_link_context',{p_hash:tokenHash});
  if(result.error){const hit=messages[result.error.message];return NextResponse.json({error:hit?hit[1]:'We could not complete this. Please try again or call us.'},{status:hit?hit[0]:503,headers});}
  if(c.operation!=='open'){const context=await db.rpc('estimate_link_context',{p_hash:tokenHash});return NextResponse.json({ok:true,result:result.data,context:context.error?null:context.data},{headers});}
  return NextResponse.json({ok:true,context:result.data},{headers});
 }catch{return NextResponse.json({error:'We could not load this estimate right now. Please try again shortly or call us.'},{status:503,headers});}
}
