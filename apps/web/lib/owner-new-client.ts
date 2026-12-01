// Add-client form rules: what a binding estimate needs, and an automatic note when none is typed.
/** Everything a binding estimate needs is required; only notes are optional. Problems are named on screen. */
export function ownerRequestProblems(v:Record<string,string>){
 const p:Record<string,string>={};
 const email=(v.email||'').trim(),phone=(v.phone||'').trim();
 if((v.name||'').trim().length<2)p.name='Enter the customer’s name.';
 if(!email&&!phone)p.phone='Enter a phone number or email.';
 if(phone&&phone.replace(/\D/g,'').length<7)p.phone='Check the phone number.';
 if(email&&!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(email))p.email='Check the email address.';
 if((v.street||'').trim().length<2)p.street='Enter the street address.';
 if((v.city||'').trim().length<2)p.city='Enter the city.';
 if((v.state||'').trim().length<2)p.state='Enter the state.';
 if(!/^\d{5}(-\d{4})?$/.test((v.postalCode||'').trim()))p.postalCode='Enter the 5-digit ZIP.';
 if(!v.serviceId)p.serviceId='Choose a service.';
 return p;
}
/** Notes are optional; a short or empty note becomes "<Service> estimate requested" so the request always saves. */
export function ownerRequestDescription(note:string,service:string){
 const text=note.trim();if(text.length>=10)return text.slice(0,1000);
 const base=`${service||'Service'} estimate requested`;return (text?`${base}: ${text}`:base).slice(0,1000);
}
