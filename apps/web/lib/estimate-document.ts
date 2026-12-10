// Customer estimate document: title rule, default conditions and payment terms, and the bounded contract
// the owner app sends to /api/estimate-send. Everything here is a starting point the owner edits per estimate.
import {z} from 'zod';

export type EstimateDocLine={description:string;cents:number|null};
export type EstimateDocument={title:string;services:string[];lines:EstimateDocLine[];conditions:string;paymentTerms:string;validDays:number};

const plain=/^[^\x00-\x1f\x7f<>]*$/;
const multiline=/^[^\x00-\x09\x0b\x0c\x0e-\x1f\x7f<>]*$/;
export const estimateDocumentSchema=z.object({
 title:z.string().trim().min(3).max(120).regex(plain),
 services:z.array(z.string().trim().min(2).max(80).regex(plain)).min(1).max(12),
 lines:z.array(z.object({description:z.string().trim().min(2).max(200).regex(plain),cents:z.number().int().min(0).max(999999999).nullable()}).strict()).min(1).max(40),
 conditions:z.string().trim().max(4000).regex(multiline),
 paymentTerms:z.string().trim().max(1000).regex(multiline),
 validDays:z.number().int().min(1).max(180),
}).strict().superRefine((v,c)=>{
 const priced=v.lines.filter(l=>l.cents!==null).length;
 if(priced!==0&&priced!==v.lines.length)c.addIssue({code:'custom',path:['lines'],message:'Show a price on every line or on none.'});
});
// Either publish the priced quote and send it in one step, or (re)send an already saved quote version.
export const estimatePublishInput=z.object({request:z.uuid(),revision:z.number().int().positive(),scope:z.string().min(10).max(5000),minutes:z.number().int().min(1).max(1440),
 rateCents:z.number().int().min(0).max(999999999).optional(),totalCents:z.number().int().min(0).max(999999999),crewSize:z.number().int().min(1).max(6),
 community:z.boolean(),eligibilityReviewed:z.boolean(),customerId:z.uuid().nullable()}).strict();
export const estimateSendInput=z.object({organization:z.uuid(),key:z.string().min(16).max(100),document:estimateDocumentSchema,
 publish:estimatePublishInput.optional(),quote:z.uuid().optional(),version:z.number().int().positive().optional()}).strict()
 .refine(v=>v.publish?v.quote===undefined&&v.version===undefined:v.quote!==undefined&&v.version!==undefined,{message:'Send a new estimate or an existing quote version.'});

// Friendlier estimate names for catalog services; anything else is title-cased as entered.
const friendly:Record<string,string>={
 'snow clearing':'Snow Clearing','snow removal':'Snow Clearing',
 'cleanout & removal':'Junk Removal','junk removal & cleanouts':'Junk Removal',
 'help around the home':'Home Repair','lawn care':'Lawn Care','yard & garden':'Yard & Garden',
 'concrete pressure washing':'Concrete Washing','accessibility help':'Accessibility Help',
};
const titleCase=(s:string)=>s.trim().replace(/\s+/g,' ').split(' ').map(w=>w&&(w==='&'?w:w[0]!.toUpperCase()+w.slice(1))).join(' ');
/** "dekalb" -> "DeKalb", "sycamore" -> "Sycamore", "il" -> "IL". Leaves mixed-case entries as typed. */
const placeNames:Record<string,string>={dekalb:'DeKalb','de kalb':'DeKalb',lasalle:'LaSalle','la salle':'LaSalle',mchenry:'McHenry'};
export function tidyCity(city:string){const t=city.trim().replace(/\s+/g,' ');if(!t||t!==t.toLowerCase()&&t!==t.toUpperCase())return t;return placeNames[t.toLowerCase()]??titleCase(t.toLowerCase());}
export function tidyState(state:string){const t=state.trim();return t.length===2?t.toUpperCase():t;}
export function serviceLabel(name:string){const key=name.trim().toLowerCase();return friendly[key]??titleCase(name);}

/** One service: "Snow Clearing Estimate". Two or more: "Multi-Service Estimate" (services listed beneath it). */
export function estimateTitle(services:string[]){
 const unique=uniqueServices(services);
 if(unique.length===1)return `${unique[0]} Estimate`.slice(0,120);
 return 'Multi-Service Estimate';
}
export function uniqueServices(services:string[]){
 const seen=new Set<string>(),out:string[]=[];
 for(const s of services){const label=serviceLabel(s);const k=label.toLowerCase();if(label.length>=2&&!seen.has(k)){seen.add(k);out.push(label.slice(0,80));}}
 return out.slice(0,12);
}

const general=[
 'Pricing is based on what we discussed and saw. If anything is different on site, we will talk with you before doing extra work.',
 'Materials and supplies are not included unless listed above.',
];
const byService:{match:RegExp;lines:string[]}[]=[
 {match:/snow/i,lines:[
  'Service begins once 2 inches or more of snow has fallen. The price is per visit and covers up to 5 inches.',
  'If the snow is deeper than 5 inches, drifted or packed, we will talk with you about the price before we start.',
  'Clearing is done by shovel or walk-behind snow blower. Salt and ice melt are not included.',
  'Visits run in route order after the snow stops, so arrival times vary during a storm.',
  'Please keep cars, hoses and other items out of the way, and mark driveway edges if you can.',
  'This estimate covers the full snow season, through April 30.',
 ]},
 {match:/mulch/i,lines:['Mulch amounts are estimated from the beds we reviewed. If more is needed, we will confirm the added cost with you before using it.']},
 {match:/lawn|mow/i,lines:['Mowing includes mowing, trimming, edging and blowing clippings off walks and drives.','Visits may move a day for rain or wet ground.']},
 {match:/leaf|leaves/i,lines:['Leaves are removed or moved to the curb as agreed for city pickup.']},
 {match:/junk|cleanout|haul/i,lines:[
  'Landfill and disposal fees are included in the price above.',
  'Hazardous materials such as paint, chemicals, fuel, tires and propane tanks are not accepted.',
  'The price is based on the items we reviewed. If there is more to haul, we will confirm the added cost with you before loading it.',
 ]},
];
export function defaultConditions(services:string[],hourly:boolean){
 const picked=byService.filter(s=>services.some(name=>s.match.test(name))).flatMap(s=>s.lines);
 const timing=hourly?['Times are estimates only. Hourly work is billed for the actual time, with a two-hour minimum per visit.']:[];
 return [...picked,...timing,...general].map(l=>'• '+l).join('\n');
}
export const defaultPaymentTerms='Payment is due when the work is done. We accept Zelle and cash. Credit and debit card payments are coming soon; a processing fee of up to 3% will apply to credit cards only. All payments are final and non-refundable.';
export const defaultValidDays=30;
/** Snow estimates are good for the whole season (through April 30); everything else defaults to 30 days. Capped at the 180-day limit. */
export function validDaysFor(services:string[],now=new Date()){
 if(!services.some(s=>/snow/i.test(s)))return defaultValidDays;
 const y=now.getMonth()>=4?now.getFullYear()+1:now.getFullYear();
 const end=new Date(y,3,30);
 return Math.max(1,Math.min(180,Math.ceil((end.getTime()-now.getTime())/86400000)));
}

export function estimateNumber(quote:string,version:number){return quote.replace(/-/g,'').slice(0,6).toUpperCase()+'-'+version;}

// One-screen estimate: new client (or an existing one), services priced from the job menu, then save or send.
const zip=/^\d{5}(-\d{4})?$/;
export const estimateClientSchema=z.object({name:z.string().trim().min(2).max(160).regex(plain),phone:z.string().trim().max(35).regex(plain),email:z.union([z.email().max(254),z.literal('')]),
 street:z.string().trim().min(2).max(200).regex(plain),city:z.string().trim().min(2).max(80).regex(plain),state:z.string().trim().min(2).max(80).regex(plain),postalCode:z.string().trim().regex(zip)}).strict()
 .refine(c=>Boolean(c.phone||c.email),{message:'Enter a phone number or email.',path:['phone']});
export const existingClientExtras=z.object({phone:z.string().trim().max(35).regex(plain).optional(),email:z.union([z.email().max(254),z.literal('')]).optional(),
 street:z.string().trim().max(200).regex(plain).optional(),city:z.string().trim().max(80).regex(plain).optional(),state:z.string().trim().max(80).regex(plain).optional(),postalCode:z.string().trim().max(10).optional()}).strict();
/** Where the mail and bills go when it isn't the work location (e.g. a landlord). */
export const mailingSchema=z.object({street:z.string().trim().min(2,'Enter the mailing street.').max(200).regex(plain),city:z.string().trim().min(2,'Enter the mailing city.').max(80).regex(plain),
 state:z.string().trim().min(2).max(80).regex(plain),postalCode:z.string().trim().regex(/^(\d{5}(-\d{4})?)?$/,'Enter the 5-digit mailing ZIP.')}).strict();
export const estimateNewInput=z.object({organization:z.uuid(),key:z.string().min(16).max(100),serviceId:z.uuid().optional(),requestId:z.uuid().optional(),revision:z.number().int().positive().optional(),minutes:z.number().int().min(1).max(1440),send:z.boolean(),
 customerId:z.uuid().optional(),client:z.union([estimateClientSchema,existingClientExtras]).optional(),mailing:mailingSchema.optional(),
 document:estimateDocumentSchema.refine(d=>d.lines.every(l=>l.cents!==null),{message:'Every line needs a price.'})}).strict()
 .refine(v=>v.requestId?v.revision!==undefined:Boolean(v.serviceId),{message:'Choose a service.',path:['serviceId']})
 .refine(v=>v.customerId||v.requestId?true:estimateClientSchema.safeParse(v.client).success,{message:'Enter the client details.',path:['client']});
