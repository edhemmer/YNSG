import {emailLayout,emailEscape,emailParagraph,emailButton,emailTextLink,emailCallout,emailSignedText,type EmailIdentity} from '../../../lib/email-layout.js';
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
 const ink='#10283c',rule='#ece6d6',gold='#c6a35b';
 const label=(t:string,color='#8a6d2f')=>`<p class="mail-label" style="margin:0 0 6px;font-size:12px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;color:${color}">${emailEscape(t)}</p>`;
 // Hero: what it is and what it costs, readable at a glance.
 const header=`<table role="presentation" width="100%" style="margin:0 0 22px;border-collapse:separate;border-spacing:0"><tr><td style="padding:6px;border-radius:18px;background-color:${ink};background-image:linear-gradient(135deg,#10283c 0%,#183c52 60%,#22495f 100%);box-shadow:0 12px 26px rgba(16,40,60,.28)"><table role="presentation" width="100%" style="border-collapse:separate;border-spacing:0;border:1px solid rgba(198,163,91,.55);border-radius:13px"><tr><td style="padding:24px 18px 22px;text-align:center;color:#ffffff"><p style="margin:0 0 10px;font-size:12px;letter-spacing:2.4px;text-transform:uppercase;color:#edd9a3;font-weight:bold">Estimate total</p><p style="margin:0;font-size:44px;line-height:1.05;font-weight:bold;color:#ffffff">${emailEscape(money(d.totalCents))}</p>${perVisit?`<p style="margin:6px 0 0;font-size:17px;color:#ffffff">per visit</p>`:''}${multi?`<p style="margin:12px 0 0;font-size:15px;line-height:1.5;color:#dbe3e9">${emailEscape(d.services.join(' · '))}</p>`:''}<table role="presentation" align="center" style="margin:14px auto 0;border-collapse:collapse"><tr><td style="width:70px;height:3px;font-size:0;line-height:0;background-color:${gold};background-image:linear-gradient(90deg,rgba(237,189,107,0),#edbd6b,rgba(237,189,107,0))">&nbsp;</td></tr></table><p style="margin:12px 0 0;font-size:13px;letter-spacing:.5px;color:#c9d4dc">Estimate ${emailEscape(d.number)}</p></td></tr></table></td></tr></table>`;
 const chip=(title:string,body:string)=>`<td class="mail-detail" width="50%" style="width:50%;padding:14px 16px;vertical-align:top;background-color:#faf8f2;background-image:linear-gradient(180deg,#fbf9f3,#f5f1e5);border:1px solid #ebe4d1;border-top:3px solid ${gold};border-radius:12px">${label(title)}${body}</td>`;
 const mailing=d.mailingAddress?.trim()||'';
 const nameHtml=`<p style="margin:0;font-size:17px;line-height:1.4;font-weight:bold">${emailEscape(d.name)}</p>`,addr=(a:string)=>`<p style="margin:3px 0 0;font-size:15px;line-height:1.45">${emailEscape(a)}</p>`;
 const gap=`<td width="12" style="width:12px;font-size:0">&nbsp;</td>`;
 // Landlords and owners who live elsewhere: the estimate is addressed to their mailing address, and the work location is shown on its own.
 const facts=`<table role="presentation" width="100%" style="border-collapse:separate;border-spacing:0;margin:0 0 ${mailing&&d.address?'12px':'24px'}"><tr>${chip(mailing?'Mail to':'Prepared for',nameHtml+(mailing?addr(mailing):d.address?addr(d.address):''))}${gap}${chip('Good through',`<p style="margin:0;font-size:17px;font-weight:bold">${emailEscape(until)}</p>`)}</tr></table>`
  +(mailing&&d.address?`<table role="presentation" width="100%" style="border-collapse:separate;border-spacing:0;margin:0 0 24px"><tr>${chip('Service location',`<p style="margin:0;font-size:17px;line-height:1.4;font-weight:bold">${emailEscape(d.address)}</p>`).replace('width="50%" style="width:50%;','width="100%" style="width:100%;')}</tr></table>`:'');
 const lineRow=(desc:string,value:string,i:number)=>`<tr><td class="mail-row" style="padding:14px 16px;background:${i%2?'#faf8f2':'#ffffff'};border-bottom:1px solid ${rule};font-size:17px;line-height:1.45">${emailEscape(desc)}</td><td class="mail-row" style="padding:14px 16px 14px 8px;background:${i%2?'#faf8f2':'#ffffff'};border-bottom:1px solid ${rule};text-align:right;white-space:nowrap;font-size:17px">${emailEscape(value)}</td></tr>`;
 const table=`<table role="presentation" width="100%" style="border-collapse:separate;border-spacing:0;margin:0 0 6px;border:1px solid #e3ddcc;border-radius:14px;overflow:hidden"><tr><td class="mail-strip" style="padding:11px 16px;background:${ink};border-bottom:3px solid ${gold}"><p style="margin:0;font-size:12px;font-weight:bold;letter-spacing:1.6px;text-transform:uppercase;color:#edd9a3">The work</p></td><td class="mail-strip" style="padding:11px 16px 11px 8px;background:${ink};border-bottom:3px solid ${gold};text-align:right"><p style="margin:0;font-size:12px;font-weight:bold;letter-spacing:1.6px;text-transform:uppercase;color:#edd9a3">${priced?'Price':'&nbsp;'}</p></td></tr>${d.lines.map((l,i)=>lineRow(l.description,priced?money(l.cents!):'',i)).join('')}<tr><td style="padding:16px;background-color:#fbf3df;background-image:linear-gradient(90deg,#fbf3df,#f6e7c2);font-size:19px;font-weight:bold;color:${ink}">Estimate total</td><td style="padding:16px 16px 16px 8px;background-color:#f6e7c2;text-align:right;font-size:20px;font-weight:bold;white-space:nowrap;color:${ink}">${emailEscape(money(d.totalCents))}</td></tr></table>`;
 // Conditions as real, spaced bullets instead of one block of text.
 const items=d.conditions.split(/\n+/).map(l=>l.replace(/^\s*[•\-*]\s*/,'').trim()).filter(Boolean);
 const list=(title:string,lines:string[])=>`<table role="presentation" width="100%" class="mail-detail" style="margin:28px 0 0;border-collapse:separate;border-spacing:0;background:#ffffff;border:1px solid #e6e1d4;border-left:5px solid #315842;border-radius:12px"><tr><td style="padding:18px 20px 6px">${label(title,'#315842')}<table role="presentation" width="100%" style="border-collapse:collapse;margin-top:6px">${lines.map(l=>`<tr><td width="20" style="width:20px;padding:0 0 12px;vertical-align:top;font-size:13px;line-height:24px;color:${gold}">&#9670;</td><td style="padding:0 0 12px;font-size:16px;line-height:1.5">${emailEscape(l)}</td></tr>`).join('')}</table></td></tr></table>`;
 const pay=d.paymentTerms?`<table role="presentation" width="100%" class="mail-detail" style="margin:16px 0 0;border-collapse:separate;border-spacing:0;background:#fdf8ec;border:1px solid #f1e6c8;border-left:5px solid ${gold};border-radius:12px"><tr><td style="padding:16px 20px">${label('Payment')}<p style="margin:0;font-size:16px;line-height:1.55;white-space:pre-wrap">${emailEscape(d.paymentTerms)}</p></td></tr></table>`:'';
 const phone=(d.identity as {phone?:string}|undefined)?.phone;
 const reach=phone?`reply to this email or call ${phone}`:'reply to this email';
 const reachHtml=phone?`reply to this email or call <span style="white-space:nowrap">${emailEscape(phone)}</span>`:'reply to this email';
 const html=emailLayout(d.company,d.title,`Your ${d.title.toLowerCase()} from ${d.company}: ${money(d.totalCents)}`,
  `<p style="margin:0 0 14px;font-size:17px">Hi ${emailEscape(first)},</p><p style="margin:0 0 24px;font-size:17px;line-height:1.6">Thank you for the opportunity to earn your business. Your estimate is below. When you’re ready, tap <strong>Accept estimate</strong> to approve it online in one step.</p>`
  +header+facts+table
  +emailButton('Accept estimate',acceptUrl)
  +emailTextLink('Not moving forward?','Decline this estimate',declineUrl)
  +(items.length?list('Good to know',items):'')
  +pay
  +`<p style="margin:26px 0 0;font-size:17px;line-height:1.55">Questions or changes? Just ${reachHtml}.</p>`,d.identity);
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
