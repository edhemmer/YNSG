import {NextResponse} from 'next/server';
import {z} from 'zod';
import {authenticated,sameOrigin,failure} from '../../../lib/session';
import {mailTransport} from '../../../lib/transactional-mail';
import {mailDeliveryReady} from '../../../lib/mail-delivery-readiness';
import {estimateSendInput} from '../../../lib/estimate-document';
const headers={'Cache-Control':'private, no-store'};
const known:Record<string,[number,string]>={
 VALIDATION:[400,'Check the estimate title, services, lines and conditions.'],
 ESTIMATE_TOTAL_MISMATCH:[409,'The line prices no longer add up to the saved total. Refresh and send again.'],
 STALE_REVISION:[409,'This request or estimate changed. Refresh, then send the newest version.'],
 TRANSITION:[409,'This estimate was already approved or closed, so it cannot be sent again.'],
 CHANGE_ORDER_REQUIRED:[409,'This work was already agreed. Change the price on the job instead.'],
 CUSTOMER_EMAIL_REQUIRED:[409,'Add the customer’s email address to their record, then send the estimate. Your price is saved.'],
 GMAIL_RECEIPT_REQUIRED:[503,'Business email is not ready. Verify the sender and enable notifications in Settings.'],
 IDEMPOTENCY_CONFLICT:[409,'This send already went out with different details. Refresh before sending again.'],
 ELIGIBILITY_REVIEW_REQUIRED:[409,'Confirm Community Rate eligibility before sending.'],
 SERVICE_REVIEW_REQUIRED:[409,'One of the requested services needs review before it can be quoted.'],
 CUSTOMER_CONFLICT:[409,'This request is linked to a different customer. Refresh and try again.'],
 NOT_FOUND:[404,'This estimate is unavailable.'],
 SETUP_REQUIRED:[409,'Finish CRM and rate setup before sending estimates.'],
};
const fail=(error:{code?:string;message:string})=>{
 if(error.code==='42501')return NextResponse.json({error:'Your account cannot send estimates.'},{status:403,headers});
 const hit=known[error.message];
 return NextResponse.json({error:hit?hit[1]:'The result is uncertain. Refresh and check the request before sending again.'},{status:hit?hit[0]:503,headers});
};
// Latest estimate sent for a quote, with its email status, so the owner can see it and resend it.
export async function GET(request:Request){try{
 const q=new URL(request.url).searchParams,organization=z.uuid().parse(q.get('organization')),quote=z.uuid().parse(q.get('quote'));
 const {db}=await authenticated();
 const doc=await db.from('estimate_documents').select('version,title,services,lines,total_cents,conditions,payment_terms,valid_days,recipient,sent_at').eq('organization_id',organization).eq('quote_id',quote).order('version',{ascending:false}).limit(1).maybeSingle();
 if(doc.error)throw doc.error;
 if(!doc.data)return NextResponse.json({estimate:null},{headers});
 const mail=await db.from('outbox').select('status').eq('organization_id',organization).eq('object_id',quote).eq('kind','quote.published').order('created_at',{ascending:false}).limit(1).maybeSingle();
 const d=doc.data;
 return NextResponse.json({estimate:{version:d.version,title:d.title,services:d.services,lines:d.lines,totalCents:d.total_cents,conditions:d.conditions,paymentTerms:d.payment_terms,validDays:d.valid_days,recipient:d.recipient,sentAt:d.sent_at},delivery:mail.error?null:mail.data?.status??null},{headers});
}catch(e){return failure(e)}}
// Owner sends a branded estimate with an approval link: publish the priced quote (or reuse a saved version), then queue the email.
export async function POST(request:Request){
 if(!sameOrigin(request))return NextResponse.json({error:'Request not accepted.'},{status:403,headers});
 try{
  const text=await request.text();if(Buffer.byteLength(text)>24000)return NextResponse.json({error:'Estimate is too large.'},{status:413,headers});
  const parsed=estimateSendInput.safeParse(JSON.parse(text));
  if(!parsed.success)return NextResponse.json({error:known.VALIDATION![1]},{status:400,headers});
  const v=parsed.data,{db}=await authenticated();
  const permission=await db.rpc('mail_delivery_status',{p_org:v.organization});if(permission.error)throw permission.error;
  if(!mailDeliveryReady(permission.data?.enabled===true,await mailTransport(v.organization),process.env.GOOGLE_GMAIL_DELIVERY_ENABLED==='true'))return NextResponse.json({error:known.GMAIL_RECEIPT_REQUIRED![1]},{status:503,headers});
  let quote=v.quote,version=v.version;
  if(v.publish){
   const p=v.publish;
   const saved=await db.rpc('publish_flexible_quote',{p_org:v.organization,p_request:p.request,p_revision:p.revision,p_scope:p.scope,p_minutes:p.minutes,p_people:p.crewSize,p_rate:p.rateCents??null,p_total:p.totalCents,p_community:p.community,p_eligibility_reviewed:p.eligibilityReviewed,p_customer:p.customerId,p_key:v.key+':quote'});
   if(saved.error)return fail(saved.error);
   const r=z.object({id:z.uuid(),version:z.number().int().positive(),laborCents:z.number().int()}).passthrough().safeParse(saved.data);
   if(!r.success)return NextResponse.json({error:'The saved estimate could not be confirmed. Refresh before sending again.'},{status:503,headers});
   quote=r.data.id;version=r.data.version;
  }
  const sent=await db.rpc('send_estimate',{p_org:v.organization,p_quote:quote,p_version:version,p_document:v.document,p_key:v.key+':send'});
  if(sent.error){const res=fail(sent.error);return v.publish?NextResponse.json({...(await res.json()),saved:{quote,version}},{status:res.status,headers}):res;}
  return NextResponse.json({delivery:{id:sent.data?.id,status:sent.data?.status,recipient:sent.data?.recipient},saved:{quote,version}},{headers});
 }catch(e){return failure(e)}
}
