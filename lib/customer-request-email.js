import {requestTiming} from './request-timing.js';
import {emailLayout,emailEscape,emailParagraph,emailSignedText,emailSummary,emailSteps} from './email-layout.js';

// Tasks that only repeat the category ("Snow clearing estimate requested") add nothing for the customer.
const genericTask=(service,task)=>{const t=String(task||'').trim().toLowerCase(),s=String(service||'').trim().toLowerCase();return !t||t==='details to discuss'||t==='not sure yet'||t===s+' estimate requested'||t==='estimate requested';};

export function customerRequestEmail(company,request,identity){
 const services=Array.isArray(request.services)&&request.services.length?request.services:[{service:request.service||'Work requested',task:request.task||''}];
 const groups=new Map();
 for(const item of services){if(!groups.has(item.service))groups.set(item.service,[]);if(!genericTask(item.service,item.task))groups.get(item.service).push(item.task);}
 const first=String(request.name||'').trim().split(/\s+/)[0]||'there';
 const chosen=typeof request.preferredTime==='string'&&request.preferredTime.trim();
 const timing=chosen?requestTiming(request.preferredTime):'Flexible. We’ll set a day and time together.';
 const greeting=`Hi ${first},`;
 const intro=`Thank you for contacting ${company}. We’ve received your request and will contact you shortly to discuss the details. A copy is below for your records.`;
 const steps=[
  'We review your request, usually within one business day.',
  chosen?'We contact you about your preferred time. It isn’t confirmed yet; we’ll let you know once it’s booked.':'We get in touch to arrange a day and time that works for you.',
  'You get a clear estimate before any work starts.'
 ];
 const close='Want to add photos or details? Just reply to this email.';
 const workText=[...groups].map(([service,tasks])=>service+(tasks.length?'\n'+tasks.map(task=>'• '+task).join('\n'):'')).join('\n');
 const workHtml=[...groups].map(([service,tasks])=>`<strong>${emailEscape(service)}</strong>${tasks.length?`<ul style="margin:6px 0 0;padding-left:22px">${tasks.map(task=>`<li style="margin:4px 0">${emailEscape(task)}</li>`).join('')}</ul>`:''}`).join('<br>');
 const text=[greeting,intro,'YOUR REQUEST','Service:\n'+workText,(chosen?'Preferred time: ':'Timing: ')+timing,'WHAT HAPPENS NEXT',...steps.map((s,i)=>`${i+1}. ${s}`),close].join('\n\n');
 const html=emailLayout(company,'Thank you for your request',`We’ve received your request and will contact you shortly.`,
  emailParagraph(greeting)+emailParagraph(intro)
  +emailSummary('Your request',[['Service',workHtml],[chosen?'Preferred time':'Timing',emailEscape(timing)]])
  +emailSteps('What happens next',steps)
  +emailParagraph(close),identity);
 return {to:request.email,subject:`Request Received | ${company}`,body:emailSignedText(text,identity),html};
}
