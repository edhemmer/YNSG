import {emailLayout,emailEscape,emailParagraph,emailButton,emailTextLink,emailCallout,emailHeading,emailSignedText,type EmailIdentity} from '../../../lib/email-layout.js';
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

export type EstimateEmailInput={company:string;recipient:string;name:string;address:string;mailingAddress?:string|null;title:string;services:string[];lines:EstimateDocLine[];totalCents:number;
 conditions:string;paymentTerms:string;validUntil:string;number:string;url:string;identity?:EmailIdentity};

/** Fragment actions the estimate page understands: open at the approval form, or at the decline step. */
export const estimateActionUrl=(url:string,action:'accept'|'decline')=>url+'&action='+action;

export function estimateMessage(d:EstimateEmailInput){
 const first=d.name.trim().split(/\s+/)[0]||'there';
 const multi=d.services.length>1;
 const until=new Date(d.validUntil).toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'America/Chicago'});
 const priced=d.lines.every(l=>l.cents!==null);
 const perVisit=d.lines.length>0&&d.lines.every(l=>/per visit/i.test(l.description));
 const acceptUrl=estimateActionUrl(d.url,'accept'),declineUrl=estimateActionUrl(d.url,'decline');
 const ink='#10283c',muted='#5d6b74',rule='#e4e0d6';
 const mailing=d.mailingAddress?.trim()||'';
 // Details as quiet label/value rows. Landlords: addressed to their mailing address; the work location is its own row.
 const detail=(label:string,value:string)=>`<tr><td class="mail-row mail-muted" width="38%" style="width:38%;padding:10px 12px 10px 0;border-bottom:1px solid ${rule};font-size:13px;letter-spacing:.6px;text-transform:uppercase;color:${muted}">${emailEscape(label)}</td><td class="mail-row" style="padding:10px 0;border-bottom:1px solid ${rule};font-size:16px;line-height:1.5">${value}</td></tr>`;
 const details=`<table role="presentation" width="100%" style="border-collapse:collapse;margin:0 0 28px;border-top:1px solid ${rule}">`
  +detail('Estimate',emailEscape(d.number))
  +detail(mailing?'Mail to':'Prepared for',emailEscape(d.name)+(mailing?'<br>'+emailEscape(mailing):d.address?'<br>'+emailEscape(d.address):''))
  +(mailing&&d.address?detail('Service location',emailEscape(d.address)):'')
  +(multi?detail('Services',emailEscape(d.services.join(', '))):'')
  +detail('Good through',emailEscape(until))+`</table>`;
 const th=(t:string,right=false)=>`<td class="mail-muted" style="padding:0 ${right?'0':'12px'} 8px ${right?'12px':'0'};border-bottom:1px solid ${ink};font-size:12px;letter-spacing:1px;text-transform:uppercase;color:${muted};${right?'text-align:right;':''}">${t}</td>`;
 const lineRow=(desc:string,value:string)=>`<tr><td class="mail-row" style="padding:14px 12px 14px 0;border-bottom:1px solid ${rule};font-size:16px;line-height:1.5">${emailEscape(desc)}</td><td class="mail-row" style="padding:14px 0 14px 12px;border-bottom:1px solid ${rule};text-align:right;white-space:nowrap;font-size:16px">${emailEscape(value)}</td></tr>`;
 const table=`<table role="presentation" width="100%" style="border-collapse:collapse;margin:0 0 4px"><tr>${th('Description')}${th(priced?'Amount':'&nbsp;',true)}</tr>${d.lines.map(l=>lineRow(l.description,priced?money(l.cents!):'')).join('')}<tr><td style="padding:14px 12px 0 0;font-size:16px">Total${perVisit?' (per visit)':''}</td><td style="padding:14px 0 0 12px;text-align:right;white-space:nowrap;font-size:17px;font-weight:bold;color:${ink}">${emailEscape(money(d.totalCents))}</td></tr></table>`;
 const items=d.conditions.split(/\n+/).map(l=>l.replace(/^\s*[•\-*]\s*/,'').trim()).filter(Boolean);
 const list=`<div style="margin:8px 0 0">${emailHeading('Good to know')}<ul style="margin:0;padding:0 0 0 20px">${items.map(l=>`<li style="margin:0 0 8px;font-size:15px;line-height:1.55">${emailEscape(l)}</li>`).join('')}</ul></div>`;
 const pay=d.paymentTerms?`<div style="margin:20px 0 0">${emailHeading('Payment')}<p style="margin:0;font-size:15px;line-height:1.55;white-space:pre-wrap">${emailEscape(d.paymentTerms)}</p></div>`:'';
 const phone=(d.identity as {phone?:string}|undefined)?.phone;
 const reach=phone?`reply to this email or call ${phone}`:'reply to this email';
 const reachHtml=phone?`reply to this email or call <span style="white-space:nowrap">${emailEscape(phone)}</span>`:'reply to this email';
 const html=emailLayout(d.company,d.title,`Your ${d.title.toLowerCase()} from ${d.company}: ${money(d.totalCents)}`,
  `<p style="margin:0 0 14px">Hi ${emailEscape(first)},</p><p style="margin:0 0 26px">Thank you for the opportunity to earn your business. Your estimate is below. When you’re ready, you can accept it online in one step.</p>`
  +details+table
  +emailButton('Accept estimate',acceptUrl)
  +emailTextLink('Not moving forward?','Decline this estimate',declineUrl)
  +(items.length?list:'')
  +pay
  +`<p style="margin:26px 0 0">Questions or changes? Just ${reachHtml}.</p>`,d.identity);
 const text=emailSignedText([`Hi ${first},`,'Thank you for the opportunity to earn your business. Your estimate is below.',`${d.title} (Estimate ${d.number})`,...(multi?[`Services: ${d.services.join(', ')}`]:[]),
  ...(mailing?[`Prepared for ${d.name}, ${mailing}`,...(d.address?[`Service location: ${d.address}`]:[])]:[`Prepared for ${d.name}${d.address?`, ${d.address}`:''}`]),`Good through ${until}`,...d.lines.map(l=>priced?`${l.description}: ${money(l.cents!)}`:`- ${l.description}`),`Estimate total: ${money(d.totalCents)}`,
  `Accept your estimate: ${acceptUrl}`,`Not moving forward? Decline it here: ${declineUrl}`,...(d.conditions?['Good to know:',d.conditions]:[]),...(d.paymentTerms?['Payment:',d.paymentTerms]:[]),
  `Questions or changes? Just ${reach}.`].join('\n\n'),d.identity);
 return {to:d.recipient,subject:`${d.title} from ${d.company}`,body:text,html};
}

export function estimateApprovedMessage(d:{company:string;to:string;name:string;address:string;title:string;totalCents:number;signer:string;ownerUrl:string;identity?:EmailIdentity}){
 const identity={...(d.identity||{}),audience:'owner' as const};
 const html=emailLayout(d.company,'Estimate approved',`${d.name} approved ${d.title}`,
  emailCallout('Approved',`${d.name} approved the ${d.title} for ${money(d.totalCents)}.\nTyped name: ${d.signer}${d.address?`\n${d.address}`:''}`,'green')
  +emailParagraph('The job is ready to schedule in your workspace.')+emailButton('Open the job',d.ownerUrl),identity);
 return {to:d.to,subject:`Estimate approved: ${d.name}`,body:`${d.name} approved the ${d.title} for ${money(d.totalCents)}.\nTyped name: ${d.signer}\n${d.address}\n\nOpen the job: ${d.ownerUrl}`,html};
}

export function estimateDeclinedMessage(d:{company:string;to:string;name:string;address:string;title:string;totalCents:number;reason:string;ownerUrl:string;identity?:EmailIdentity}){
 const identity={...(d.identity||{}),audience:'owner' as const};
 const reason=d.reason.trim();
 const html=emailLayout(d.company,'Estimate declined',`${d.name} declined ${d.title}`,
  emailCallout('Declined',`${d.name} declined the ${d.title} for ${money(d.totalCents)}.${d.address?`\n${d.address}`:''}`,'navy')
  +(reason?emailCallout('Their note',reason,'gold'):emailParagraph('They didn’t leave a note.'))
  +emailParagraph('A quick, friendly follow-up call can sometimes turn this around, or tell you what to change next time.')+emailButton('Open the request',d.ownerUrl),identity);
 return {to:d.to,subject:`Estimate declined: ${d.name}`,body:`${d.name} declined the ${d.title} for ${money(d.totalCents)}.\n${d.address}\n\n${reason?`Their note: ${reason}`:'They didn’t leave a note.'}\n\nOpen the request: ${d.ownerUrl}`,html};
}
