import {emailLayout,emailButton,emailHeading,emailSignedText,type EmailIdentity} from '../../../lib/email-layout.js';
import type {InvoiceDocument} from './invoice-document.js';
const escape=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const money=(c:number)=>(c/100).toLocaleString('en-US',{style:'currency',currency:'USD'});
export function invoiceMessage(d:InvoiceDocument,identity?:EmailIdentity,options:{payUrl?:string}={}){
 const payUrl=d.balanceCents>0&&options.payUrl&&/^https:\/\//.test(options.payUrl)?options.payUrl:null;
 if(!d.recipient)throw Error('INVOICE_CUSTOMER_DETAILS_REQUIRED');
 const customer=d.recipient;
 const address=[customer.street,customer.city,[customer.region,customer.postalCode].filter(Boolean).join(' ')].filter(Boolean).join(', ');
 const issued=new Date(d.issuedAt).toLocaleDateString('en-US',{timeZone:d.timezone});
 const text=[`Hi ${customer.name.trim().split(/\s+/)[0]||customer.name},`,'Thank you for choosing us. Your invoice is below, with a printable PDF attached for your records.',`Invoice ${d.number}`,`Issued ${issued}`,...(d.dueDate?[`Payment due: ${d.dueDate}`]:[]),`Customer: ${customer.name}`,...(customer.mailing?[`Bill to: ${customer.mailing}`,`Service location: ${address}`]:[`Service address: ${address}`]),`Email: ${customer.email}`,`Phone: ${customer.phone}`,...d.lines.map(l=>`${l.description}: ${l.chargedCents?money(l.chargedCents):'No charge'}`),`Subtotal: ${money(d.subtotalCents??d.totalCents)}`,...(d.taxComponents?.length?d.taxComponents.map(c=>`${c.label} (${c.ratePpm/10000}%): ${money(c.taxCents)}`):[`Sales tax: ${money(d.taxCents??0)}`]),`Invoice total: ${money(d.totalCents)}`,`Credits after corrections: ${money(d.creditCents||0)}`,...(d.credits||[]).map(c=>`${c.reversesId?'Credit correction':'Credit'} ${money(c.totalCents)}: ${c.reason}`),`Payments received: ${money(d.paidCents)}`,`Remaining balance: ${money(d.balanceCents)}`,...(payUrl?[`Pay online: ${payUrl}`]:[]),'Invoice terms:',d.terms,'Reply to this email if you have a question.'].join('\n\n');
 const ink='#10283c',muted='#5d6b74',rule='#e4e0d6';
 const status=d.balanceCents>0?(d.paidCents>0||(d.creditCents||0)>0?'Partially paid':'Payment due'):'Paid in full';
 const detail=(label:string,value:string)=>`<tr><td class="mail-row mail-muted" width="38%" style="width:38%;padding:10px 12px 10px 0;border-bottom:1px solid ${rule};font-size:13px;letter-spacing:.6px;text-transform:uppercase;color:${muted}">${escape(label)}</td><td class="mail-row" style="padding:10px 0;border-bottom:1px solid ${rule};font-size:16px;line-height:1.5">${value}</td></tr>`;
 const contact=[customer.email,customer.phone].filter(x=>x&&x.trim()).map(escape).join('<br>');
 const details=`<table role="presentation" width="100%" style="border-collapse:collapse;margin:0 0 28px;border-top:1px solid ${rule}">`
  +detail('Invoice',escape(String(d.number)))
  +detail('Issued',escape(issued)+(d.dueDate?` · Due ${escape(d.dueDate)}`:''))
  +detail('Status',escape(status))
  +detail(customer.mailing?'Bill to':'Billed to',escape(customer.name)+'<br>'+escape(customer.mailing||address)+(contact?'<br>'+contact:''))
  +detail(customer.mailing?'Service location':'Service address',escape(address))+`</table>`;
 const th=(t:string,right=false)=>`<td class="mail-muted" style="padding:0 ${right?'0':'12px'} 8px ${right?'12px':'0'};border-bottom:1px solid ${ink};font-size:12px;letter-spacing:1px;text-transform:uppercase;color:${muted};${right?'text-align:right;':''}">${t}</td>`;
 const row=(desc:string,value:string)=>`<tr><td class="mail-row" style="padding:14px 12px 14px 0;border-bottom:1px solid ${rule};font-size:16px;line-height:1.5;white-space:pre-wrap">${escape(desc)}</td><td class="mail-row" style="padding:14px 0 14px 12px;border-bottom:1px solid ${rule};text-align:right;white-space:nowrap;font-size:16px">${escape(value)}</td></tr>`;
 const sum=(t:string,v:string)=>`<tr><td style="padding:8px 12px 0 0;font-size:15px;color:${muted}">${escape(t)}</td><td style="padding:8px 0 0 12px;text-align:right;white-space:nowrap;font-size:15px;color:${muted}">${escape(v)}</td></tr>`;
 const extra=Boolean(d.taxCents)||Boolean(d.taxComponents?.length)||d.paidCents>0||(d.creditCents||0)>0;
 const work=`<table role="presentation" width="100%" style="border-collapse:collapse;margin:0 0 4px"><tr>${th('Description')}${th('Amount',true)}</tr>${d.lines.map(l=>row(l.description,l.chargedCents?money(l.chargedCents):'No charge')).join('')}`
  +(extra?sum('Subtotal',money(d.subtotalCents??d.totalCents))
   +(d.taxComponents?.length?d.taxComponents.map(c=>sum(`${c.label} (${c.ratePpm/10000}%)`,money(c.taxCents))).join(''):(d.taxCents?sum('Sales tax',money(d.taxCents)):''))
   +sum('Invoice total',money(d.totalCents))
   +((d.creditCents||0)>0?sum('Credits after corrections','−'+money(d.creditCents||0))+(d.credits||[]).map(c=>sum(`${c.reversesId?'Credit correction':'Credit'}: ${c.reason}`,money(c.totalCents))).join(''):'')
   +(d.paidCents>0?sum('Payments received','−'+money(d.paidCents)):''):'')
  +`<tr><td style="padding:14px 12px 0 0;font-size:16px">${d.balanceCents>0?'Balance due':'Balance'}</td><td style="padding:14px 0 0 12px;text-align:right;white-space:nowrap;font-size:17px;font-weight:bold;color:${ink}">${escape(money(d.balanceCents))}</td></tr></table>`;
 const pay=payUrl?emailButton(`Pay ${money(d.balanceCents)} now`,payUrl):'';
 const terms=`<div style="margin:24px 0 0">${emailHeading('Payment terms')}<p style="margin:0;font-size:15px;line-height:1.55;white-space:pre-wrap">${escape(d.terms)}</p></div>`;
 const html=emailLayout(d.businessName, `Invoice ${d.number}`, `Your invoice from ${d.businessName}: ${money(d.balanceCents)} ${d.balanceCents>0?'due':'balance'}`,
  `<p style="margin:0 0 14px">Hi ${escape(customer.name.trim().split(/\s+/)[0]||customer.name)},</p><p style="margin:0 0 26px">Thank you for choosing us. Your invoice is below, and a printable PDF is attached for your records.</p>`
  +details+work+pay+terms
  +`<p style="margin:26px 0 0">Questions about anything on your invoice? Just reply to this email or call. Thank you for supporting a local business.</p>`,identity);
 return {to:customer.email,subject:`Invoice ${d.number} from ${d.businessName.replace(/,? LLC$/,'')}`,body:emailSignedText(text,identity),html};
}
