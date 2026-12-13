import { appointmentReminderCurrent } from "./appointment-reminder-guard";
import {completeInvoicePayments} from './complete-invoice-payments';
import {invoiceRecordState} from './invoice-record-contract';
import {recurringMessage} from "./recurring-message";
import {mailTransport,sendBusinessEmail} from "./transactional-mail";
import {dispatchSampleMail} from './sample-mail';
import {delayMessage} from './delay-message';
import {ownerRequestUrl} from './email-links';
import {customerRequestEmail} from '../../../lib/customer-request-email.js';
import {emailIdentity} from '../../../lib/email-layout.js';
import {visitInviteIcs} from "./calendar-ics";
import type { SupabaseClient } from "@supabase/supabase-js";
import { accessToken } from "./google-server";
import { emailRaw, sendEmail, GoogleFailure, hash } from "./google-core";
import { customerLinkToken, customerLinkUrl } from "./customer-links";
import {
  appointmentMessage,
  type AppointmentMessageInput,
} from "./appointment-message";
import { invoicePdf } from "./invoice-pdf";
import { invoiceDocument } from "./invoice-document";
import { paidInvoiceMessage } from "./paid-invoice-message";
import { invoiceMessage } from "./invoice-message";
import {estimateMessage,estimateFinalNoteMessage,estimateApprovedMessage,estimateDeclinedMessage,estimateLinkToken,estimateLinkUrl} from "./estimate-message";
import {estimateNumber,tidyCity,tidyState} from "./estimate-document";
import { requestDeclinedMessage } from "./request-message";
import { ownerRequestEmail } from "../../../lib/owner-request-email.js";
type Intent = {
  id: string;
  object_id: string;
  kind: string;
  lease_token: string;
  payload: Record<string, unknown>;
};
// Everything an estimate email (first send or reminder) shows, read fresh for the version being sent.
async function estimateEmailBase(db:SupabaseClient,org:string,quoteId:string,version:number,recipient:unknown){
  const doc=await db.from("estimate_documents").select("title,services,lines,total_cents,conditions,payment_terms,valid_days,recipient").eq("organization_id",org).eq("quote_id",quoteId).eq("version",version).maybeSingle();
  if(doc.error||!doc.data||doc.data.recipient!==recipient)return null;
  const quote=await db.from("quotes").select("request_id,customer_id").eq("organization_id",org).eq("id",quoteId).single();
  if(quote.error)return null;
  // Landlords: the estimate goes to their mailing address; the work address stays the service location.
  const owner=await db.from("customers").select("mailing_street,mailing_city,mailing_region,mailing_postal_code").eq("organization_id",org).eq("id",quote.data.customer_id).maybeSingle();
  const m=owner.error?null:owner.data;
  const mailingAddress=m?.mailing_street?[m.mailing_street,m.mailing_city,[m.mailing_region,m.mailing_postal_code].filter(Boolean).join(" ")].filter(Boolean).join(", "):null;
  const request=await db.from("service_requests").select("original_submission").eq("organization_id",org).eq("id",quote.data.request_id).single();
  if(request.error||!request.data?.original_submission)return null;
  const submission=request.data.original_submission;
  return {doc:doc.data,mailingAddress,name:String(submission.name||''),
    address:[submission.street,submission.city&&tidyCity(String(submission.city)),submission.state&&tidyState(String(submission.state))].filter(Boolean).join(", ")};
}
function invoicePayUrl(organization:string,invoice:string){const origin=process.env.APP_ORIGIN;if(!origin)return undefined;try{const url=new URL('/invoice',origin);if(url.protocol!=='https:')return undefined;url.search=new URLSearchParams({organization,invoice,return:'account'}).toString();return url.toString();}catch{return undefined;}}
export async function dispatchGoogleMail(org: string, db: SupabaseClient) {
  const config = await db
    .from("configuration_versions")
    .select("settings")
    .eq("organization_id", org)
    .order("version", { ascending: false })
    .limit(1)
    .single();
  if(config.error)throw new GoogleFailure('APPROVED_SENDER_REQUIRED');
  const service=await mailTransport(org);if(service&&!service.ready)throw Error('MAIL_SERVICE_REQUIRED');
  const {token,account}=service?{token:'',account:{email:config.data.settings.sender,gmail_test:'accepted'}}:await accessToken(org);
  if(!service&&(process.env.GOOGLE_GMAIL_DELIVERY_ENABLED!=='true'||account.gmail_test!=='accepted'))throw new GoogleFailure('GMAIL_TEST_REQUIRED');
  if(!service&&config.data.settings.sender?.toLowerCase()!==account.email?.toLowerCase())throw new GoogleFailure('APPROVED_SENDER_REQUIRED');
  const identity=emailIdentity(config.data.settings,org);
  const { data, error } = await db.rpc("claim_outbox", {
    p_org: org,
    p_limit: 5,
  });
  if (error) throw new GoogleFailure("OUTBOX_UNAVAILABLE");
  const results = [];
  for (const item of (data || []) as Intent[]) {
    let to: string, subject: string, body: string;
    let html: string | undefined, replyTo: string | undefined = config.data.settings.sender;
    let attachment: {filename:string;bytes:Uint8Array} | undefined;
    let calendar: string | undefined;
    if (item.kind === "request.owner_notification") {
      to = config.data.settings.notificationRecipient;
      subject = config.data.settings.displayName + " New Request";
      const request = await db.from("service_requests").select("original_submission")
        .eq("organization_id", org).eq("id", item.object_id).single();
      if (request.error || !request.data?.original_submission) continue;
      const submission = request.data.original_submission;
      const selections = submission.services?.length ? submission.services
        : [{ service: submission.service || "Work details require review", task: submission.task || "Not sure yet" }];
      const ownerUrl = ownerRequestUrl(process.env.APP_ORIGIN!,item.object_id,org);
      const rendered = ownerRequestEmail(submission, selections, item.object_id,
        config.data.settings.displayName, "", ownerUrl,identity);
      body = rendered.text;
      html = rendered.html;
      replyTo = submission.email;
    } else if (item.kind === "request.customer_receipt") {
      const request=await db.from("service_requests").select("original_submission").eq("organization_id",org).eq("id",item.object_id).single();
      if(request.error||!request.data?.original_submission||request.data.original_submission.email!==item.payload.recipient)continue;
      ({to,subject,body,html}=customerRequestEmail(config.data.settings.displayName,request.data.original_submission,identity));
    } else if (item.kind === 'recurring.confirmation' || item.kind === 'recurring.stopped') {
      const detail=await db.rpc('recurring_notice_data',{p_org:org,p_outbox:item.id});
      if(detail.error||!detail.data)continue;
      try{({to,subject,body,html}=recurringMessage(config.data.settings.displayName,detail.data,identity));}catch{continue;}
    } else if (item.kind === "invoice.delivery" || item.kind === "invoice.paid") {
      const invoice = await db.from("invoices").select("id,number,issued_at,total_cents,snapshot")
        .eq("organization_id", org).eq("id", item.object_id).single();
      if(invoice.error) continue;
      try {
        const [complete] = await completeInvoicePayments(db,org,[invoice.data]);
        const document = invoiceDocument(complete!);
        const administration=await db.rpc("invoice_mail_admin",{p_org:org,p_invoice:item.object_id});if(administration.error)throw Error("INVOICE_ADMIN_UNAVAILABLE");document.dueDate=invoiceRecordState.pick({dueDate:true}).strict().parse(administration.data).dueDate;
        const rendered = item.kind === "invoice.paid" ? paidInvoiceMessage(document,item.payload.review,identity) : invoiceMessage(document,identity,{payUrl:invoicePayUrl(org,item.object_id)});
        if(rendered.to !== item.payload.recipient) continue;
        ({to,subject,body,html} = rendered);
        if(item.kind === "invoice.delivery") attachment = {filename:`invoice-${document.number}.pdf`,bytes:await invoicePdf(document)};
      } catch { continue; }
    } else if (item.kind === "quote.published" || item.kind === "quote.reminder" || item.kind === "quote.final_note") {
      // Customer estimate with a private approval link. The first email issues the link under this outbox
      // lease; reminders carry that same link (derived from the original email), never a new one.
      const version=Number(item.payload.version);
      const base=await estimateEmailBase(db,org,item.object_id,version,item.payload.recipient);
      if(!base)continue;
      const key=process.env.GOOGLE_TOKEN_ENCRYPTION_KEY||"";
      let tokenValue:string,issued;
      if(item.kind==="quote.published"){
        try{tokenValue=estimateLinkToken(org,item.id,key);}catch{continue;}
        issued=await db.rpc("issue_estimate_link",{p_org:org,p_outbox:item.id,p_lease:item.lease_token,p_hash:hash(tokenValue)});
      }else{
        if(typeof item.payload.source!=="string")continue;
        try{tokenValue=estimateLinkToken(org,item.payload.source,key);}catch{continue;}
        issued=await db.rpc("estimate_reminder_link",{p_org:org,p_outbox:item.id,p_lease:item.lease_token,p_hash:hash(tokenValue)});
      }
      if(issued.error||!issued.data)continue;
      const common={company:config.data.settings.displayName,recipient:issued.data.recipient,name:base.name,title:base.doc.title,services:base.doc.services,totalCents:base.doc.total_cents,
        validUntil:issued.data.expiresAt,number:estimateNumber(item.object_id,version),identity};
      try{
        const url=estimateLinkUrl(process.env.APP_ORIGIN!,tokenValue);
        if(item.kind==="quote.final_note")({to,subject,body,html}=estimateFinalNoteMessage({...common,validDays:Number(issued.data.validDays)||base.doc.valid_days,url}));
        else ({to,subject,body,html}=estimateMessage({...common,address:base.address,mailingAddress:base.mailingAddress,lines:base.doc.lines,conditions:base.doc.conditions,paymentTerms:base.doc.payment_terms,url,
          ...(item.kind==="quote.reminder"?{reminder:(Number(item.payload.step)===2?2:1) as 1|2}:{})}));
      }catch{continue;}
    } else if (item.kind === "quote.owner_approved") {
      const notice=await db.rpc("estimate_approval_notice",{p_org:org,p_outbox:item.id});
      if(notice.error||!notice.data?.requestId)continue;
      const n=notice.data;
      try{({to,subject,body,html}=estimateApprovedMessage({company:config.data.settings.displayName,to:config.data.settings.notificationRecipient,name:String(n.name||'Customer'),address:String(n.address||''),
        title:String(n.title||'Estimate'),totalCents:Number(n.totalCents)||0,signer:String(n.signer||''),ownerUrl:ownerRequestUrl(process.env.APP_ORIGIN!,n.requestId,org),identity}));}catch{continue;}
    } else if (item.kind === "quote.owner_declined") {
      const notice=await db.rpc("estimate_decline_notice",{p_org:org,p_outbox:item.id});
      if(notice.error||!notice.data?.requestId)continue;
      const n=notice.data;
      try{({to,subject,body,html}=estimateDeclinedMessage({company:config.data.settings.displayName,to:config.data.settings.notificationRecipient,name:String(n.name||'Customer'),address:String(n.address||''),
        title:String(n.title||'Estimate'),totalCents:Number(n.totalCents)||0,reason:String(n.reason||''),ownerUrl:ownerRequestUrl(process.env.APP_ORIGIN!,n.requestId,org),identity}));}catch{continue;}
    } else if (item.kind === "request.declined") {
      const request = await db.from("service_requests").select("original_submission")
        .eq("organization_id", org).eq("id", item.object_id).single();
      if (request.error || request.data.original_submission.email !== item.payload.recipient) continue;
      const declineReason=item.payload.reason;
      if(declineReason!==undefined&&(typeof declineReason!=='string'||declineReason.trim().length<2||declineReason.length>1000))continue;
      ({ to, subject, body, html } = requestDeclinedMessage(config.data.settings.displayName, request.data.original_submission,identity,declineReason as string|undefined,org));
    } else if(item.kind==='appointment.delay_notice'){
      const appointment=await db.from('appointments').select('request_id,timezone,status,revision').eq('organization_id',org).eq('id',item.object_id).single();
      if(appointment.error||appointment.data.status!=='reserved'||appointment.data.revision!==item.payload.appointmentRevision)continue;
      const request=await db.from('service_requests').select('original_submission').eq('organization_id',org).eq('id',appointment.data.request_id).single();
      if(request.error||request.data.original_submission.email!==item.payload.recipient)continue;
      try{({to,subject,body,html}=delayMessage(config.data.settings.displayName,request.data.original_submission.email,request.data.original_submission.name,String(item.payload.eta),appointment.data.timezone,identity));}catch{continue;}
    } else {
      const supported = [
        "appointment.owner_approval",
        "appointment.confirmation",
        "appointment.reminder",
        "appointment.owner_reminder",
        "appointment.owner_confirmation",
        "appointment.declined_time",
        "appointment.declined_service",
        "appointment.canceled",
        "appointment.reschedule_requested",
      ];
      if (!supported.includes(item.kind)) continue;
      const appointment = await db
        .from("appointments")
        .select(
          "request_id,arrival_at,timezone,status,revision,response_version",
        )
        .eq("organization_id", org)
        .eq("id", item.object_id)
        .single();
      if (appointment.error) continue;
      // Recheck reminder revision and arrival before issuing a customer link or sending.
      // The canonical database begin_delivery check remains the final concurrency guard.
      if (!appointmentReminderCurrent(item.kind, item.payload, appointment.data)) continue;
      if(item.kind==='appointment.canceled'&&(appointment.data.status!=='canceled'||appointment.data.revision!==item.payload.appointmentRevision))continue;
      const request = await db
        .from("service_requests")
        .select("original_submission")
        .eq("organization_id", org)
        .eq("id", appointment.data.request_id)
        .single();
      if (request.error) continue;
      let link:
        | { manageUrl: string; confirmUrl: string; rescheduleUrl: string }
        | undefined;
      let recipient = request.data.original_submission.email;
      if (item.kind!=='appointment.canceled'&&
        ![
          "appointment.owner_approval",
          "appointment.owner_reminder",
        "appointment.owner_confirmation",
          "appointment.reschedule_requested",
        ].includes(item.kind)
      ) {
        const tokenValue = customerLinkToken(
          org,
          item.id,
          appointment.data.revision,
          process.env.GOOGLE_TOKEN_ENCRYPTION_KEY || "",
        );
        const issued = await db.rpc("issue_customer_request_link", {
          p_org: org,
          p_outbox: item.id,
          p_lease: item.lease_token,
          p_hash: hash(tokenValue),
        });
        if (issued.error) continue;
        recipient = issued.data.recipient;
        link = {
          manageUrl: customerLinkUrl(process.env.APP_ORIGIN!, tokenValue),
          confirmUrl: customerLinkUrl(
            process.env.APP_ORIGIN!,
            tokenValue,
            "confirm",
          ),
          rescheduleUrl: customerLinkUrl(
            process.env.APP_ORIGIN!,
            tokenValue,
            "reschedule",
          ),
        };
      }
      let preference: AppointmentMessageInput["preference"];
      if (item.kind === "appointment.reschedule_requested") {
        const saved = await db
          .from("customer_schedule_preferences")
          .select("preferred_local_start,note")
          .eq("organization_id", org)
          .eq("id", item.payload.preferenceId)
          .eq("status", "pending")
          .maybeSingle();
        if (saved.error || !saved.data) continue;
        preference = saved.data;
      }
      const ownerUrl = ownerRequestUrl(process.env.APP_ORIGIN!,appointment.data.request_id,org);
      const rendered = appointmentMessage({
        kind: item.kind as AppointmentMessageInput["kind"],
        organization:org,
        company: config.data.settings.displayName,
        identity,
        recipient,
        notificationRecipient: config.data.settings.notificationRecipient,
        request: request.data.original_submission,
        arrivalAt: appointment.data.arrival_at,
        timezone: appointment.data.timezone,
        ownerUrl,
        ...(link || {}),
        ...(preference ? { preference } : {}),
        ...(typeof item.payload.reason === "string"
          ? { reason: item.payload.reason }
          : {}),
      });
      ({ to, subject, body, html } = rendered);
      if (item.kind === "appointment.confirmation") {
        try {
          calendar = visitInviteIcs({
            appointmentId: item.object_id,
            revision: appointment.data.revision,
            start: appointment.data.arrival_at,
            company: config.data.settings.displayName,
            address: [request.data.original_submission.street, request.data.original_submission.city].filter(Boolean).join(", ") || null,
            phone: (identity as {phone?:string|null}|undefined)?.phone ?? null,
          });
        } catch { calendar = undefined; }
      }
    }
    let raw: string;
    try {
      raw = emailRaw(account.email!, to, subject, body, "ynsg-" + item.id, {
        fromName: config.data.settings.displayName,
        ...(html === undefined ? {} : { html }),
        ...(replyTo === undefined ? {} : { replyTo }),
        ...(attachment === undefined ? {} : { attachment }),
        ...(calendar === undefined ? {} : { calendar }),
      });
    } catch {
      continue;
    }
    const begin = await db.rpc("begin_delivery", {
      p_org: org,
      p_id: item.id,
      p_lease: item.lease_token,
    });
    if (begin.error || begin.data?.status !== "sending") continue;
    let status = "needs_reconciliation",
      providerId: string | null = null;
    try {
      providerId = service?await sendBusinessEmail(org,item.id,{to,subject,body,html,replyTo,attachment,...(calendar===undefined?{}:{calendar})}):await sendEmail(token, raw);
      status = "accepted";
    } catch (e) {
      if (typeof (e as {status?:number})?.status==='number' && (e as {status:number}).status >= 400 && (e as {status:number}).status < 500)
        status = "failed";
    }
    const finish = await db.rpc("finish_delivery", {
      p_org: org,
      p_id: item.id,
      p_lease: item.lease_token,
      p_status: status,
      p_provider_id: providerId,
      p_error: status === "accepted" ? null : "Email delivery requires review",
    });
    results.push({
      id: item.id,
      status: finish.error ? "needs_reconciliation" : status,
    });
  }
  results.push(...await dispatchSampleMail(org,db,token,account.email!,config.data.settings,results.length?1:3,fetch,service?(id,m)=>sendBusinessEmail(org,id,m):undefined));
  return results;
}
