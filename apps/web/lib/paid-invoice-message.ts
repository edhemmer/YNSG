import {emailLayout,emailButton,emailSignedText,type EmailIdentity} from '../../../lib/email-layout.js';
import type { InvoiceDocument } from './invoice-document.js';
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function paidInvoiceMessage(d:InvoiceDocument,review:unknown,identity?:EmailIdentity){
 if(!d.recipient||d.totalCents<=0||d.balanceCents!==0||d.paidCents<=0||d.paidCents!==d.totalCents-(d.creditCents||0))throw Error('CONFIRMED_FULL_PAYMENT_REQUIRED');
 let reviewUrl:string|undefined;
 if(review&&typeof review==='object'&&'enabled' in review&&review.enabled===true){
  if(!('url' in review)||typeof review.url!=='string')throw Error('REVIEW_URL_REQUIRED');
  const u=new URL(review.url);
  if(u.protocol!=='https:'||u.username||u.password||/^\/(owner|login|account|auth)(\/|$)/.test(u.pathname))throw Error('INVALID_REVIEW_URL');
  reviewUrl=u.toString();
 }
 const total=(d.paidCents/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
 const greeting=`Hi ${d.recipient.name.trim().split(/\s+/)[0]||'there'},`;
 const thanks=`Thank you for your payment. Invoice ${d.number} for ${total} ${d.creditCents?'is settled after its recorded credits.':'is paid in full.'} We appreciate you choosing ${d.businessName.replace(/,? LLC$/,'')}.`;
 const ask='If you have a moment, we’d appreciate a review of your experience.';
 return {to:d.recipient.email,subject:`Thank you for your payment`,
 body:emailSignedText([greeting,thanks,...(reviewUrl?[ask,reviewUrl]:[]),'If you need anything else, you can reply to this email.'].join('\n\n'),identity),
 html:emailLayout(d.businessName,'Thank you',`Invoice ${d.number} ${d.creditCents?'is settled after recorded credits':'is paid in full'}`, `<p>${escape(greeting)}</p><div class="mail-detail"><p style="font-size:13px;text-transform:uppercase;letter-spacing:1px">Payment confirmed</p><p><strong>Invoice ${escape(String(d.number))} · ${total}</strong><br>${d.creditCents?'Settled after recorded credits':'Paid in full'} · No balance remaining</p></div><p>Thank you for your payment. We appreciate you choosing ${escape(d.businessName)}.</p>${reviewUrl?`<p>${ask}</p>${emailButton("Leave a review",reviewUrl)}`:''}<p>If you need anything else, you can reply to this email.</p>`,identity)}
}
