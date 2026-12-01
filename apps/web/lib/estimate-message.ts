import {emailLayout,emailEscape,emailParagraph,emailButton,emailCallout,emailSignedText,type EmailIdentity} from '../../../lib/email-layout.js';
import type {EstimateDocLine} from './estimate-document.ts';
import {createHmac,hkdfSync} from 'node:crypto';
import {applicationOrigin} from './email-links.ts';

const money=(c:number)=>(c/100).toLocaleString('en-US',{style:'currency',currency:'USD'});

// Separate cryptographic purpose from appointment links: this key only derives estimate approval tokens.
export function estimateLinkToken(organization:string,outbox:string,encryptionKey:string){
 const master=Buffer.from(encryptionKey,'base64');if(master.length!==32)throw Error('LINK_KEY_REQUIRED');
 const key=Buffer.from(hkdfSync('sha256',master,Buffer.alloc(0),'ynsg/estimate-link/v1',32));
 return createHmac('sha256',key).update(JSON.stringify([organization,outbox])).digest('base64url');
}
/** The token rides in the fragment, which is never sent to servers, logs or referrers. */
export function estimateLinkUrl(origin:string,token:string){
 if(!/^[A-Za-z0-9_-]{43}$/.test(token))throw Error('LINK_ORIGIN_REQUIRED');
 return applicationOrigin(origin)+'/estimate#'+new URLSearchParams({token});
}

export type EstimateEmailInput={company:string;recipient:string;name:string;address:string;title:string;services:string[];lines:EstimateDocLine[];totalCents:number;
 conditions:string;paymentTerms:string;validUntil:string;number:string;url:string;identity?:EmailIdentity};

export function estimateMessage(d:EstimateEmailInput){
 const first=d.name.trim().split(/\s+/)[0]||'there';
 const multi=d.services.length>1;
 const until=new Date(d.validUntil).toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'America/Chicago'});
 const priced=d.lines.every(l=>l.cents!==null);
 const row=(label:string,value:string,strong=false)=>`<tr><td style="padding:10px 0;border-bottom:1px solid #d6dfd7;${strong?'font-weight:bold;font-size:18px;':''}">${emailEscape(label)}</td><td style="padding:10px 0 10px 12px;text-align:right;border-bottom:1px solid #d6dfd7;white-space:nowrap;${strong?'font-weight:bold;font-size:18px;':''}">${emailEscape(value)}</td></tr>`;
 const header=`<div style="margin:0 0 22px;padding:20px 18px;background:#10283c;border-radius:14px;text-align:center;color:#ffffff"><p style="margin:0 0 6px;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#edd9a3;font-weight:bold">Estimate ${emailEscape(d.number)}</p><p style="margin:0;font-size:26px;line-height:1.25;font-weight:bold;color:#ffffff">${emailEscape(d.title)}</p>${multi?`<p style="margin:8px 0 0;font-size:14px;line-height:1.5;color:#c9d4dc">${emailEscape(d.services.join(' · '))}</p>`:''}</div>`;
 const forWho=`<p style="margin:0 0 18px;font-size:15px;color:#52636c">Prepared for <strong style="color:#10283c">${emailEscape(d.name)}</strong>${d.address?`<br>${emailEscape(d.address)}`:''}<br>Valid through ${emailEscape(until)}</p>`;
 const table=`<table role="presentation" width="100%" style="border-collapse:collapse;margin:0 0 8px">${d.lines.map(l=>priced?row(l.description,money(l.cents!)):`<tr><td colspan="2" style="padding:10px 0;border-bottom:1px solid #d6dfd7">${emailEscape(l.description)}</td></tr>`).join('')}${row('Estimate total',money(d.totalCents),true)}</table>`;
 const html=emailLayout(d.company,'Your estimate',`Your ${d.title.toLowerCase()} from ${d.company}: ${money(d.totalCents)}`,
  `<p>Hi ${emailEscape(first)},</p><p>Thank you for asking us to take a look. Your estimate is below. When it looks right, tap <strong>Review &amp; approve estimate</strong> and we’ll get you on the schedule.</p>`
  +header+forWho+table
  +emailButton('Review & approve estimate',d.url)
  +(d.conditions?emailCallout('Conditions',d.conditions,'navy'):'')
  +(d.paymentTerms?emailCallout('Payment',d.paymentTerms,'gold'):'')
  +emailParagraph('Questions or changes? Just reply to this email or give us a call. We would rather do it right than do it cheap.'),d.identity);
 const text=emailSignedText([`Hi ${first},`,'Thank you for asking us to take a look. Your estimate is below.',`${d.title} (Estimate ${d.number})`,...(multi?[`Services: ${d.services.join(', ')}`]:[]),
  `Prepared for ${d.name}${d.address?`, ${d.address}`:''}`,`Valid through ${until}`,...d.lines.map(l=>priced?`${l.description}: ${money(l.cents!)}`:`- ${l.description}`),`Estimate total: ${money(d.totalCents)}`,
  `Review and approve your estimate: ${d.url}`,...(d.conditions?['Conditions:',d.conditions]:[]),...(d.paymentTerms?['Payment:',d.paymentTerms]:[]),
  'Questions or changes? Just reply to this email or give us a call.'].join('\n\n'),d.identity);
 return {to:d.recipient,subject:`${d.title} from ${d.company}`,body:text,html};
}

export function estimateApprovedMessage(d:{company:string;to:string;name:string;address:string;title:string;totalCents:number;signer:string;ownerUrl:string;identity?:EmailIdentity}){
 const identity={...(d.identity||{}),audience:'owner' as const};
 const html=emailLayout(d.company,'Estimate approved',`${d.name} approved ${d.title}`,
  emailCallout('Approved',`${d.name} approved the ${d.title} for ${money(d.totalCents)}.\nTyped name: ${d.signer}${d.address?`\n${d.address}`:''}`,'green')
  +emailParagraph('The job is ready to schedule in your workspace.')+emailButton('Open the job',d.ownerUrl),identity);
 return {to:d.to,subject:`Estimate approved: ${d.name}`,body:`${d.name} approved the ${d.title} for ${money(d.totalCents)}.\nTyped name: ${d.signer}\n${d.address}\n\nOpen the job: ${d.ownerUrl}`,html};
}
