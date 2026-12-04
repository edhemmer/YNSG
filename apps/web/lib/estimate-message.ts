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
 const perVisit=d.lines.length>0&&d.lines.every(l=>/per visit/i.test(l.description));
 const ink='#10283c',muted='#5a6b75',rule='#e6e1d4';
 const label=(t:string,color=muted)=>`<p class="mail-label" style="margin:0 0 6px;font-size:13px;font-weight:bold;letter-spacing:1.2px;text-transform:uppercase;color:${color}">${emailEscape(t)}</p>`;
 // Header: what it is and what it costs, readable at a glance.
 const header=`<div style="margin:0 0 24px;padding:24px 20px;background:${ink};border-radius:14px;text-align:center;color:#ffffff"><p style="margin:0 0 8px;font-size:13px;letter-spacing:1.6px;text-transform:uppercase;color:#edd9a3;font-weight:bold">Estimate total</p><p style="margin:0;font-size:40px;line-height:1.1;font-weight:bold;color:#ffffff">${emailEscape(money(d.totalCents))}</p>${perVisit?`<p style="margin:6px 0 0;font-size:17px;color:#ffffff">per visit</p>`:''}${multi?`<p style="margin:10px 0 0;font-size:16px;line-height:1.5;color:#dbe3e9">${emailEscape(d.services.join(' · '))}</p>`:''}<p style="margin:10px 0 0;font-size:14px;color:#c9d4dc">Estimate ${emailEscape(d.number)}</p></div>`;
 const facts=`<table role="presentation" width="100%" style="border-collapse:collapse;margin:0 0 26px"><tr><td style="padding:0 0 14px;border-bottom:1px solid ${rule}">${label('Prepared for')}<p style="margin:0;font-size:17px;line-height:1.45;font-weight:bold">${emailEscape(d.name)}</p>${d.address?`<p style="margin:2px 0 0;font-size:16px;line-height:1.45">${emailEscape(d.address)}</p>`:''}</td></tr><tr><td style="padding:14px 0 0">${label('Good through')}<p style="margin:0;font-size:17px;font-weight:bold">${emailEscape(until)}</p></td></tr></table>`;
 const lineRow=(desc:string,value:string)=>`<tr><td style="padding:14px 0;border-bottom:1px solid ${rule};font-size:17px;line-height:1.45">${emailEscape(desc)}</td><td style="padding:14px 0 14px 12px;border-bottom:1px solid ${rule};text-align:right;white-space:nowrap;font-size:17px">${emailEscape(value)}</td></tr>`;
 const table=`${label('The work')}<table role="presentation" width="100%" style="border-collapse:collapse;margin:0 0 4px;border-top:2px solid ${ink}">${d.lines.map(l=>lineRow(l.description,priced?money(l.cents!):'')).join('')}<tr><td style="padding:16px 0 0;font-size:19px;font-weight:bold">Total</td><td style="padding:16px 0 0 12px;text-align:right;font-size:19px;font-weight:bold;white-space:nowrap">${emailEscape(money(d.totalCents))}</td></tr></table>`;
 // Conditions as real, spaced bullets instead of one block of text.
 const items=d.conditions.split(/\n+/).map(l=>l.replace(/^\s*[•\-*]\s*/,'').trim()).filter(Boolean);
 const list=(title:string,lines:string[])=>`<div style="margin:30px 0 0">${label(title,'#315842')}<table role="presentation" width="100%" style="border-collapse:collapse">${lines.map(l=>`<tr><td width="18" style="width:18px;padding:0 0 14px;vertical-align:top;font-size:17px;line-height:1.5;color:#c6a35b;font-weight:bold">•</td><td style="padding:0 0 14px;font-size:16px;line-height:1.5">${emailEscape(l)}</td></tr>`).join('')}</table></div>`;
 const phone=(d.identity as {phone?:string}|undefined)?.phone;
 const reach=phone?`reply to this email or call ${phone}`:'reply to this email';
 const html=emailLayout(d.company,d.title,`Your ${d.title.toLowerCase()} from ${d.company}: ${money(d.totalCents)}`,
  `<p style="margin:0 0 14px;font-size:17px">Hi ${emailEscape(first)},</p><p style="margin:0 0 24px;font-size:17px;line-height:1.55">Thank you for the opportunity to earn your business. Your estimate is below. You can review and approve it online in one step.</p>`
  +header+facts+table
  +emailButton('Review & approve estimate',d.url)
  +(items.length?list('Good to know',items):'')
  +(d.paymentTerms?`<div style="margin:26px 0 0">${label('Payment','#315842')}<p style="margin:0;font-size:16px;line-height:1.5">${emailEscape(d.paymentTerms)}</p></div>`:'')
  +`<p style="margin:26px 0 0;font-size:17px;line-height:1.55">Questions or changes? Just ${emailEscape(reach)}. We’d rather do it right than do it cheap.</p>`,d.identity);
 const text=emailSignedText([`Hi ${first},`,'Thank you for the opportunity to earn your business. Your estimate is below.',`${d.title} (Estimate ${d.number})`,...(multi?[`Services: ${d.services.join(', ')}`]:[]),
  `Prepared for ${d.name}${d.address?`, ${d.address}`:''}`,`Good through ${until}`,...d.lines.map(l=>priced?`${l.description}: ${money(l.cents!)}`:`- ${l.description}`),`Estimate total: ${money(d.totalCents)}`,
  `Review and approve your estimate: ${d.url}`,...(d.conditions?['Good to know:',d.conditions]:[]),...(d.paymentTerms?['Payment:',d.paymentTerms]:[]),
  `Questions or changes? Just ${reach}. We’d rather do it right than do it cheap.`].join('\n\n'),d.identity);
 return {to:d.recipient,subject:`${d.title} from ${d.company}`,body:text,html};
}

export function estimateApprovedMessage(d:{company:string;to:string;name:string;address:string;title:string;totalCents:number;signer:string;ownerUrl:string;identity?:EmailIdentity}){
 const identity={...(d.identity||{}),audience:'owner' as const};
 const html=emailLayout(d.company,'Estimate approved',`${d.name} approved ${d.title}`,
  emailCallout('Approved',`${d.name} approved the ${d.title} for ${money(d.totalCents)}.\nTyped name: ${d.signer}${d.address?`\n${d.address}`:''}`,'green')
  +emailParagraph('The job is ready to schedule in your workspace.')+emailButton('Open the job',d.ownerUrl),identity);
 return {to:d.to,subject:`Estimate approved: ${d.name}`,body:`${d.name} approved the ${d.title} for ${money(d.totalCents)}.\nTyped name: ${d.signer}\n${d.address}\n\nOpen the job: ${d.ownerUrl}`,html};
}
