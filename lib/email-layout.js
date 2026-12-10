export const emailEscape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const emailParagraph = text => `<p style="margin:0 0 18px;white-space:pre-wrap;overflow-wrap:anywhere">${emailEscape(text)}</p>`;
export const YNSG_EMAIL_IDENTITY=Object.freeze({logoUrl:'https://www.yourneighborhoodserviceguy.com/assets/logo.jpg',ownerName:'Ed Hemmer',phone:'815-680-1775',website:'yourneighborhoodserviceguy.com',social:Object.freeze({facebook:'https://www.facebook.com/YourNeighborhoodServiceGuy',instagram:'https://www.instagram.com/yourneighborhoodserviceguy/'})});
export function emailIdentity(settings,organization){
 const {audience,...identity}=emailIdentityRaw(settings,organization);
 return {logoUrl:identity.logoUrl,ownerName:identity.ownerName,...(identity.phone?{phone:identity.phone}:{}),...(identity.website?{website:identity.website}:{}),...(Object.keys(identity.social).length?{social:identity.social}:{})};
}
function emailIdentityRaw(settings,organization){
 const defaults=organization==='a933d657-14d3-46b6-85e6-21d973e4ed97'?YNSG_EMAIL_IDENTITY:{};
 return normalizeIdentity({logoUrl:settings?.brand?.logoUrl===undefined?defaults.logoUrl:settings.brand.logoUrl,ownerName:settings?.brand?.ownerName===undefined?defaults.ownerName:settings.brand.ownerName,phone:settings?.brand?.phone===undefined?defaults.phone:settings.brand.phone,website:settings?.brand?.website===undefined?defaults.website:settings.brand.website,social:settings?.brand?.social===undefined?defaults.social:settings.brand.social});
}
function normalizeIdentity(identity={}){
 let logoUrl=null;
 if(identity.logoUrl){const u=new URL(identity.logoUrl);if(u.protocol!=='https:'||u.username||u.password)throw Error('INVALID_EMAIL_LOGO');logoUrl=u.toString();}
 const ownerName=String(identity.ownerName||'').trim();
 if(ownerName.length>160||/[\r\n]/.test(ownerName))throw Error('INVALID_EMAIL_SIGNATURE');
 const phone=String(identity.phone||'').trim(),website=String(identity.website||'').trim();
 if((phone&&!/^[0-9+().\- ]{7,25}$/.test(phone))||(website&&!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(website)))throw Error('INVALID_EMAIL_CONTACT');
 const social={};
 for(const [key,host] of [['facebook','facebook.com'],['instagram','instagram.com']]){const raw=identity.social?.[key];if(!raw)continue;const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||!(u.hostname===host||u.hostname.endsWith('.'+host)))throw Error('INVALID_EMAIL_SOCIAL');social[key]=u.toString();}
 // Owner notifications are written to the business owner: no customer signature or customer footer.
 return {logoUrl,ownerName:identity.audience==='owner'?'':ownerName,phone,website,social,audience:identity.audience==='owner'?'owner':'customer'};
}
export function emailSignedText(text,identity){const {ownerName}=normalizeIdentity(identity);return text+(ownerName?'\n\nBest Regards,\n'+ownerName:'');}
// Quiet, professional palette (matches the logo): ink #10283c, forest #315842, gold accent #c6a35b used sparingly.
const FONT="'Outfit','Segoe UI','Helvetica Neue',Helvetica,Arial,sans-serif";
const INK='#10283c',MUTED='#5d6b74',RULE='#e4e0d6',SOFT='#faf9f6';
const safeUrl=url=>{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password)throw Error('INVALID_EMAIL_ACTION');return u.toString();};
/** Primary action: a solid button. Secondary: outlined. */
export function emailButton(label, url, secondary=false) {
 const href=emailEscape(safeUrl(url));
 const style=`display:inline-block;min-width:200px;padding:14px 28px;border:1px solid #315842;border-radius:6px;background:${secondary?'#ffffff':'#315842'};color:${secondary?'#315842':'#ffffff'};font-family:${FONT};font-size:16px;font-weight:bold;line-height:1.3;text-align:center;text-decoration:none`;
 return `<table role="presentation" width="100%" style="margin:28px 0 ${secondary?'24px':'8px'};border-collapse:collapse"><tr><td align="center"><a class="${secondary?'mail-button-secondary':'mail-button'}" href="${href}" target="_blank" rel="noopener noreferrer" style="${style}">${emailEscape(label)}</a></td></tr></table>`;
}
/** A quiet, smaller underlined text link, for the less-chosen answer (e.g. "Decline this estimate"). */
export function emailTextLink(lead, label, url){
 return `<p class="mail-quiet" style="margin:4px 0 28px;text-align:center;font-family:${FONT};font-size:14px;line-height:1.5;color:${MUTED}">${lead?emailEscape(lead)+' ':''}<a class="mail-text-link" href="${emailEscape(safeUrl(url))}" target="_blank" rel="noopener noreferrer" style="color:${MUTED};text-decoration:underline">${emailEscape(label)}</a></p>`;
}
/** Small uppercase section heading. */
export const emailHeading=(t)=>`<p class="mail-label" style="margin:0 0 8px;font-size:12px;letter-spacing:1.2px;text-transform:uppercase;color:${MUTED}">${emailEscape(t)}</p>`;
const TONES={gold:'#c6a35b',green:'#315842',navy:'#10283c'};
export const emailCallout=(title,text,tone='gold')=>`<table role="presentation" width="100%" class="mail-detail" style="margin:22px 0;border-collapse:collapse;background:${SOFT};border-left:3px solid ${TONES[tone]||TONES.gold}"><tr><td style="padding:14px 18px">${title?emailHeading(title):''}<p style="margin:0;white-space:pre-wrap;font-size:16px;line-height:1.6">${emailEscape(text)}</p></td></tr></table>`;
/** Label/value rows separated by thin lines. rows: [[label, html]] — values must already be escaped markup. */
export function emailSummary(title,rows){
 const body=rows.map(([label,value])=>`<tr><td class="mail-row" style="padding:12px 0;border-bottom:1px solid ${RULE}"><p class="mail-muted" style="margin:0 0 3px;font-size:12px;letter-spacing:1px;text-transform:uppercase;color:${MUTED}">${emailEscape(label)}</p><div style="font-size:16px;line-height:1.55">${value}</div></td></tr>`).join('');
 return `<div style="margin:24px 0">${title?emailHeading(title):''}<table role="presentation" width="100%" style="border-collapse:collapse;border-top:1px solid ${RULE}">${body}</table></div>`;
}
/** Numbered "what happens next" steps. */
export function emailSteps(title,steps){
 return `<div style="margin:26px 0 24px">${title?emailHeading(title):''}<table role="presentation" width="100%" style="border-collapse:collapse">${steps.map((step,i)=>`<tr><td width="34" style="width:34px;padding:0 10px 12px 0;vertical-align:top"><div class="mail-step" style="width:24px;height:24px;border-radius:50%;border:1px solid ${INK};color:${INK};font-size:13px;line-height:24px;text-align:center">${i+1}</div></td><td style="padding:1px 0 12px;vertical-align:top;font-size:16px;line-height:1.55">${emailEscape(step)}</td></tr>`).join('')}</table></div>`;
}
export function emailLayout(company, title, preview, content, identity) {
 const {logoUrl,ownerName,phone,website,social,audience}=normalizeIdentity(identity);
 const owner=audience==='owner';
 const socialLinks=Object.entries({facebook:'Facebook',instagram:'Instagram'}).filter(([key])=>social[key]).map(([key,label])=>'<a href="'+emailEscape(social[key])+'" style="color:'+MUTED+';text-decoration:underline">'+label+'</a>').join(' &nbsp;·&nbsp; ');
 const logo=logoUrl?`<tr><td class="mail-logo" style="padding:28px 24px 20px;text-align:center;background:#ffffff;border-bottom:1px solid ${RULE}"><img src="${emailEscape(logoUrl)}" alt="${emailEscape(company)} logo" width="170" style="display:block;width:170px;max-width:60%;height:auto;margin:auto;border:0"></td></tr>`:`<tr><td class="mail-logo" style="padding:24px;text-align:center;background:#ffffff;border-bottom:1px solid ${RULE};font-size:18px;font-weight:bold;color:${INK}">${emailEscape(company)}</td></tr>`;
 const signature=ownerName?`<p class="mail-sign" style="margin:30px 0 0;font-size:16px;line-height:1.6">Best Regards,<br>${emailEscape(ownerName)}<br><span class="mail-muted" style="font-size:14px;color:${MUTED}">Owner, ${emailEscape(company)}</span></p>`:'';
 const contact=owner?'<p style="margin:0">Owner notification</p>':[phone?'<a href="tel:'+emailEscape(phone.replace(/[^+0-9]/g,''))+'" style="color:'+INK+';text-decoration:none">'+emailEscape(phone)+'</a>':'',website?'<a href="https://'+emailEscape(website)+'" style="color:'+INK+';text-decoration:none">'+emailEscape(website)+'</a>':''].filter(Boolean).map(x=>'<p style="margin:0 0 4px">'+x+'</p>').join('')+(socialLinks?'<p style="margin:8px 0 0">Follow us: '+socialLinks+'</p>':'')+'<p style="margin:8px 0 0">Serving DeKalb to St. Charles, Illinois</p>';
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>
@media(max-width:480px){.mail-content{padding:26px 20px!important}.mail-title{font-size:22px!important}.mail-button,.mail-button-secondary{display:block!important;min-width:0!important}.mail-stack{display:block!important;width:100%!important;padding:0 0 12px!important}}
.mail-content table td{vertical-align:top}
@media(prefers-color-scheme:dark){.mail-body,.mail-outer,.mail-footer{background:#0f171e!important}.mail-card{background:#172029!important;border-color:#26343f!important}.mail-content{background:#172029!important;color:#e6ebee!important}.mail-logo{background:#ffffff!important}.mail-content h1,.mail-content p,.mail-content td,.mail-content li,.mail-content div{color:#e6ebee!important}.mail-content .mail-detail{background:#1d2a35!important}.mail-content .mail-label,.mail-content .mail-muted,.mail-content .mail-quiet,.mail-content .mail-text-link{color:#a9b6bf!important}.mail-content .mail-row{border-color:#2c3c49!important}.mail-content .mail-step{border-color:#e6ebee!important}.mail-content a{color:#9fd3b6!important}.mail-content .mail-button{background:#3d6b52!important;color:#ffffff!important;border-color:#3d6b52!important}.mail-footer p,.mail-footer a{color:#a9b6bf!important}}
</style></head><body class="mail-body" style="margin:0;padding:0;background:#f4f3ef;color:${INK};font-family:${FONT};-webkit-text-size-adjust:100%"><div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${emailEscape(preview)}</div><table class="mail-outer" role="presentation" width="100%" style="border-collapse:collapse;background:#f4f3ef"><tr><td style="padding:28px 12px 32px"><table class="mail-card" role="presentation" width="100%" style="max-width:600px;margin:auto;border-collapse:separate;border-spacing:0;background:#ffffff;border:1px solid ${RULE};border-radius:8px;overflow:hidden">${logo}<tr><td class="mail-content" style="padding:32px 36px 34px;background:#ffffff;color:${INK};font-family:${FONT};font-size:16px;line-height:1.6;text-align:left;overflow-wrap:anywhere"><h1 class="mail-title" style="margin:0 0 20px;font-family:${FONT};font-size:24px;line-height:1.25;font-weight:bold;color:${INK}">${emailEscape(title)}</h1>${content}${signature}</td></tr></table><table role="presentation" width="100%" style="max-width:600px;margin:auto;border-collapse:collapse"><tr><td class="mail-footer" style="padding:20px 24px 0;text-align:center;font-family:${FONT};font-size:13px;line-height:1.6;color:${MUTED}"><p style="margin:0 0 2px;color:${INK}">${emailEscape(company)}</p><p style="margin:0 0 8px;font-style:italic">We’re Here to Help.</p>${contact}</td></tr></table></td></tr></table></body></html>`;
}
