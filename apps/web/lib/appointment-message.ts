import {futureProjectInvitation,declineSignature} from './decline-message.ts';
import {requestTiming} from '../../../lib/request-timing.js';
import {emailLayout,emailParagraph,emailButton,emailSignedText,type EmailIdentity} from '../../../lib/email-layout.js';
type Submission = {
  name?: string;
  phone?: string;
  email?: string;
  street?: string;
  city?: string;
  service?: string;
  task?: string;
  services?: { service: string; task?: string }[];
};
export type AppointmentMessageInput = {
  kind:
    | "appointment.owner_approval"
    | "appointment.confirmation"
    | "appointment.reminder"
    | "appointment.owner_reminder"
    | "appointment.owner_confirmation"
    | "appointment.declined_time"
    | "appointment.declined_service"
    | "appointment.reschedule_requested"
    | "appointment.canceled";
  company: string;
  organization?:string;
  identity?: EmailIdentity;
  recipient: string;
  notificationRecipient: string;
  request: Submission;
  arrivalAt: string;
  timezone: string;
  manageUrl?: string;
  confirmUrl?: string;
  rescheduleUrl?: string;
  ownerUrl: string;
  reason?: string;
  preference?: { preferred_local_start: string | null; note: string };
};
const firstName=(n?:string)=>String(n||'').trim().split(/\s+/)[0]||'there';
// Outdoor work depends on the weather; say so plainly on confirmations and reminders.
const OUTDOOR=/lawn|leaf|leaves|yard|mow|mulch|weed|snow|pressure|garden|bush|plant/i;
function appointmentText(v: AppointmentMessageInput) {
  const when = new Intl.DateTimeFormat("en-US", {
    weekday:"long",month:"long",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short",
    timeZone: v.timezone,
  }).format(new Date(v.arrivalAt));
  const services = v.request.services?.length
    ? [...v.request.services.reduce((groups, s) => groups.set(s.service, [...(groups.get(s.service) || []), ...(s.task ? [s.task] : [])]), new Map<string, string[]>())]
        .map(([service, tasks]) => service + (tasks.length ? ": " + tasks.join(", ") : ""))
        .join("\n")
    : (v.request.service || "Work details require review") + (v.request.task ? ": " + v.request.task : "");
  const address = [v.request.street, v.request.city].filter(Boolean).join(", ");
  const work = "Requested work:\n" + services + "\n\nAddress: " + address;
  const ownerSubject = v.company + " New Request";
  if (v.kind === "appointment.owner_approval")
    return {
      to: v.notificationRecipient,
      subject: ownerSubject,
      body: `A customer has requested an appointment.\n\n${v.request.name || "Customer"}\n${address}\nPhone: ${v.request.phone || "See service request"}\nEmail: ${v.request.email || "See service request"}\nArrival: ${when}\n\n${services}\n\nCheck the work, any material pickups, and the time needed before you confirm the visit:\n${v.ownerUrl}`,
    };
  if (v.kind === "appointment.owner_reminder" || v.kind === "appointment.owner_confirmation")
    return {
      to: v.notificationRecipient,
      subject: v.kind === "appointment.owner_confirmation" ? "Service appointment booked" : "Your upcoming service appointment",
      body: `${v.kind === "appointment.owner_confirmation" ? "The appointment is booked" : "A reminder about your upcoming appointment"} with ${v.request.name || "the customer"}.\n\nArrival: ${when}\n${work}\nPhone: ${v.request.phone || "See service order"}\nEmail: ${v.request.email || "See service order"}\n\nReview the job details and anything you'll need to bring:\n${v.ownerUrl}`,
    };
  if (v.kind === "appointment.reschedule_requested")
    return {
      to: v.notificationRecipient,
      subject: "Customer requested another appointment time",
      body: `${v.request.name || "The customer"} requested another time.\n\n${work}\n\nPreferred time: ${requestTiming(v.preference?.preferred_local_start || undefined, "See the customer’s message")}\n${v.preference?.note || ""}\n\nIf there is already a confirmed appointment, it stays booked until you approve a replacement. A declined time is no longer reserved.\nReview the same request:\n${v.ownerUrl}`,
    };
  if(v.kind==='appointment.canceled')return {to:v.recipient,subject:'Your appointment has been canceled',body:`Hi ${firstName(v.request.name)},\n\nYour visit with ${v.company} on ${when} has been canceled.${v.reason?'\n\n'+v.reason:''}\n\n${work}\n\nYour request is still saved. If you’d like to set up another time, just reply to this email. Nothing you’ve already agreed to or paid has changed.`};
  if (!v.manageUrl) throw Error("CUSTOMER_LINK_REQUIRED");
  if (
    v.kind === "appointment.confirmation" ||
    v.kind === "appointment.reminder"
  ) {
    if (!v.confirmUrl || !v.rescheduleUrl)
      throw Error("CUSTOMER_ACTIONS_REQUIRED");
    const reminder = v.kind === "appointment.reminder";
    return {
      to: v.recipient,
      subject: reminder
        ? "Reminder: your service appointment"
        : "Your appointment is confirmed",
      body: `Hi ${firstName(v.request.name)},\n\n${reminder ? "A quick reminder about your upcoming visit with" : "You’re all set. Your visit is booked with"} ${v.company}.\n\nArrival: ${when}\n${work}${OUTDOOR.test(services)?"\n\nOutdoor work is weather permitting. If the weather doesn’t cooperate, we’ll reach out to move your visit.":""}\n\nPlease confirm you’ll be there:\n${v.confirmUrl}\n\nNeed a different time?\n${v.rescheduleUrl}\nYour current time stays reserved until a new one is approved.\n\nIf the job turns out to need more than what’s listed, we’ll talk with you before doing any extra work.\n\n${reminder ? `Need to reach us before the visit? Reply to this email${v.identity?.phone ? " or call " + v.identity.phone : ""}.` : `Questions? Just reply to this email${v.identity?.phone ? " or call " + v.identity.phone : ""}.`}`,
    };
  }
  const declinedTime = v.kind === "appointment.declined_time";
  return {
    to: v.recipient,
    subject: declinedTime
      ? "Please choose another appointment time"
      : "About your service request",
    body: `Hi ${firstName(v.request.name)},\n\n${declinedTime ? "We’re not available at the time you picked, but we’d still like to help. You can choose another time below, and your service details are saved." : v.reason ? "Thank you for reaching out." : "Thank you for reaching out. We won’t be able to take on this particular project, but thank you for thinking of us."}${v.reason ? "\n" + v.reason : ""}\n\n${work}\n\n${declinedTime ? "Choose another time:" : "See the details:"}\n${v.manageUrl}\n\n${declinedTime ? "We’ll confirm the new time once we’ve looked it over.\n\n" : ""}${!declinedTime&&futureProjectInvitation(v.organization)?futureProjectInvitation(v.organization)+"\n\n":""}Reply to this email with any questions.`,
  };
}

export function appointmentMessage(v: AppointmentMessageInput) {
 const message=appointmentText(v);
 const titles:Record<AppointmentMessageInput['kind'],string>={
  'appointment.owner_approval':'Appointment to review',
  'appointment.owner_reminder':'Your upcoming visit',
  'appointment.owner_confirmation':'Appointment booked',
  'appointment.reschedule_requested':'A new time requested',
  'appointment.confirmation':'Your appointment is confirmed',
  'appointment.reminder':'Your appointment reminder',
  'appointment.declined_time':'Let’s find another time',
  'appointment.declined_service':'About your request',
  'appointment.canceled':'Your appointment is canceled',
 };
 const owner=['appointment.owner_approval','appointment.owner_reminder','appointment.owner_confirmation','appointment.reschedule_requested'].includes(v.kind);
 const actions=new Map<string,string>();
 if(owner)actions.set(v.ownerUrl,'Open service request');
 else {
  if(v.confirmUrl)actions.set(v.confirmUrl,'Confirm attendance');
  if(v.rescheduleUrl)actions.set(v.rescheduleUrl,'Request another time');
  if(v.manageUrl&&!['appointment.confirmation','appointment.reminder'].includes(v.kind)&&!actions.has(v.manageUrl))actions.set(v.manageUrl,v.kind==='appointment.declined_time'?'Choose another time':'View appointment update');
 }
 if(v.kind==='appointment.declined_service'&&futureProjectInvitation(v.organization))actions.set('https://www.yourneighborhoodserviceguy.com/services','Explore home & yard services');
 const content=message.body.split('\n\n').map(block=>{
  const parts:string[]=[];let lines:string[]=[];
  const flush=()=>{if(lines.length){const text=lines.join('\n');parts.push(/^(Arrival:|Requested work:|Preferred time:)/.test(text)?'<div class="mail-detail">'+emailParagraph(text)+'</div>':emailParagraph(text));lines=[];}};
  for(const line of block.split('\n')){
   const label=actions.get(line);
   if(label){flush();parts.push(emailButton(label,line,label==='Request another time'));}
   else lines.push(line);
  }
  flush();
  return parts.join('');
 }).join('');
 const signature=v.kind.startsWith('appointment.declined_')?declineSignature(v.organization):'';
 const ownerMail=v.kind.startsWith('appointment.owner_')||v.kind==='appointment.reschedule_requested';
 const signedIdentity=ownerMail?{...v.identity,audience:'owner' as const}:signature?{...v.identity,ownerName:''}:v.identity;
 const signedBody=signature?message.body+'\n\n'+signature:message.body;
 return {...message,body:emailSignedText(signedBody,signedIdentity),html:emailLayout(v.company,titles[v.kind],message.subject,content+(signature?emailParagraph(signature):''),signedIdentity)};
}
