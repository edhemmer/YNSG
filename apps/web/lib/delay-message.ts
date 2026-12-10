import {emailLayout,emailParagraph,emailSignedText,type EmailIdentity} from '../../../lib/email-layout.js';
export function delayMessage(company:string,recipient:string,name:string,eta:string,timezone:string,identity:EmailIdentity){
 const at=new Date(eta);if(!Number.isFinite(at.getTime()))throw Error('INVALID_ETA');
 const when=new Intl.DateTimeFormat('en-US',{timeZone:timezone,hour:'numeric',minute:'2-digit',timeZoneName:'short'}).format(at);
 const first=String(name||'').trim().split(/\s+/)[0]||'there';
 const message=`Hi ${first}, we’re running a little behind for your visit today. We now expect to arrive around ${when}. Thanks for your patience, and sorry for the wait. If you need to reach us, just reply to this email.`;
 return {to:recipient,subject:`Running a little behind today`,body:emailSignedText(message,identity),html:emailLayout(company,'Running a little behind','We now expect to arrive around '+when,emailParagraph(`Hi ${first},`)+emailParagraph(`We’re running a little behind for your visit today. We now expect to arrive around ${when}.`)+emailParagraph('Thanks for your patience, and sorry for the wait. If you need to reach us, just reply to this email.'),identity)};
}
