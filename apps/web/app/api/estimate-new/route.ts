import {NextResponse} from 'next/server';
import {z} from 'zod';
import {authenticated,sameOrigin,failure} from '../../../lib/session';
import {mailTransport} from '../../../lib/transactional-mail';
import {mailDeliveryReady} from '../../../lib/mail-delivery-readiness';
import {estimateNewInput} from '../../../lib/estimate-document';
const headers={'Cache-Control':'private, no-store'};
const known:Record<string,[number,string]>={
 VALIDATION:[400,'Check the client details and each line.'],
 ADDRESS_REQUIRED:[409,'This client has no address yet. Add the street, city and ZIP.'],
 CUSTOMER_EMAIL_REQUIRED:[409,'Add the client’s email to send the estimate, or tap Save instead.'],
 GMAIL_RECEIPT_REQUIRED:[503,'Business email isn’t ready, so the estimate wasn’t sent. Tap Save instead, or finish email setup in Settings.'],
 SERVICE_REVIEW_REQUIRED:[409,'That service needs review before it can be estimated.'],
 IDEMPOTENCY_CONFLICT:[409,'This estimate changed while saving. Tap the button again.'],
 SETUP_REQUIRED:[409,'Finish rate setup in Settings before creating estimates.'],
 NOT_FOUND:[404,'That client is no longer available. Pick them again.'],
 STALE_REVISION:[409,'This request changed. Close and reopen it, then try again.'],
 TRANSITION:[409,'This request is already past the estimate step.'],
 CHANGE_ORDER_REQUIRED:[409,'This estimate was already approved. Change the price on the job instead.'],
 CUSTOMER_CONFLICT:[409,'This request belongs to a different client.'],
 MAILING_ADDRESS_INCOMPLETE:[400,'Add the mailing street and city, or turn off the separate mailing address.'],
};
// Client search for the estimate screen.
export async function GET(request:Request){try{
 const q=new URL(request.url).searchParams,organization=z.uuid().parse(q.get('organization')),query=z.string().max(80).parse(q.get('query')||'');
 const {db}=await authenticated();const r=await db.rpc('estimate_clients',{p_org:organization,p_query:query});if(r.error)throw r.error;
 return NextResponse.json({clients:r.data||[]},{headers});
}catch(e){return failure(e)}}
// Create the client (if new), the request and quote, and save or send the estimate in one step.
export async function POST(request:Request){
 if(!sameOrigin(request))return NextResponse.json({error:'Request not accepted.'},{status:403,headers});
 try{
  const text=await request.text();if(Buffer.byteLength(text)>32000)return NextResponse.json({error:'Estimate is too large.'},{status:413,headers});
  const parsed=estimateNewInput.safeParse(JSON.parse(text));
  if(!parsed.success)return NextResponse.json({error:parsed.error.issues[0]?.message||known.VALIDATION![1]},{status:400,headers});
  const v=parsed.data,{db}=await authenticated();
  if(v.send){
   const permission=await db.rpc('mail_delivery_status',{p_org:v.organization});if(permission.error)throw permission.error;
   if(!mailDeliveryReady(permission.data?.enabled===true,await mailTransport(v.organization),process.env.GOOGLE_GMAIL_DELIVERY_ENABLED==='true'))return NextResponse.json({error:known.GMAIL_RECEIPT_REQUIRED![1]},{status:503,headers});
  }
  const input={...(v.customerId?{customerId:v.customerId}:{}),...(v.client?{client:v.client}:{}),...(v.requestId?{requestId:v.requestId,revision:v.revision}:{serviceId:v.serviceId}),minutes:v.minutes,send:v.send,document:v.document,...(v.mailing?{mailing:v.mailing}:{})};
  const r=await db.rpc('create_estimate_with_mailing',{p_org:v.organization,p_input:input,p_key:v.key});
  if(r.error){
   if(r.error.code==='42501')return NextResponse.json({error:'Your account can’t create estimates.'},{status:403,headers});
   const hit=known[r.error.message];return NextResponse.json({error:hit?hit[1]:'The result is uncertain. Check Requests before trying again.'},{status:hit?hit[0]:503,headers});
  }
  return NextResponse.json({estimate:r.data},{headers});
 }catch(e){return failure(e)}
}
