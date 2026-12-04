/**
 * YNSG private job menu (owner-only pricing guide, Nov 30 2026).
 *
 * Owner decisions:
 * - One hour is the base for most tasks; longer tasks round up in 30-minute steps.
 * - Prices follow the live hourly settings (standard and Community Rate).
 * - The 2-hour visit minimum stays for hands-on work; flat route services (mowing, snow)
 *   are priced per visit and are not stretched to the minimum.
 * - Mowing is $40 flat: mow, blow, trim and edge on a standard lot.
 * - Junk/cleanout work is priced by fraction of the 14x6x4 ft trailer, plus a landfill
 *   disposal line by estimated weight. Never haul more than 4,000 lb per trip.
 * - The menu is a private guide. It never appears on the website or customer documents.
 */
export type MenuMethod='flat'|'task'|'hourly';
export type MenuItem={
 id:string;
 service:string;          // matches site/service-catalog.js group
 name:string;             // what you call the job
 matches:string[];        // catalog task names this item prices by default
 method:MenuMethod;       // flat = fixed per visit; task = hours x rate; hourly = billed on actual time
 minutes:number;          // planned time (task/hourly) or typical time (flat)
 flatCents?:number;       // flat-price items only
 includes:string;
 watch?:string;           // what makes the job run long or need a re-quote
};
export type Rates={standardCents:number;communityCents:number;minimumMinutes:number;incrementMinutes:number};
export const liveDefaultRates:Rates={standardCents:7000,communityCents:4500,minimumMinutes:120,incrementMinutes:30};

const m=(service:string,items:Omit<MenuItem,'service'>[])=>items.map(i=>({...i,service}));
export const jobMenu:MenuItem[]=[
 ...m('Help around the home',[
  {id:'lock-swap',name:'Door knob or lever swap (door already drilled)',matches:['Door hardware'],method:'task',minutes:60,includes:'Remove old set, install customer-supplied knob or lever, adjust latch and strike.',watch:'Old door, mismatched backset or a latch that needs chiseling.'},
  {id:'deadbolt',name:'Deadbolt replacement (door already drilled)',matches:[],method:'task',minutes:60,includes:'Install customer-supplied deadbolt, align strike, test with all keys.',watch:'Strike plate needs mortising or the frame is out of square.'},
  {id:'smart-lock',name:'Smart lock install (door already drilled)',matches:['Smart lock installation'],method:'task',minutes:60,includes:'Install, pair to the customer phone/app, set codes, test lock and unlock.',watch:'Wi-Fi bridge setup, thick or thin doors, app accounts the customer cannot log into.'},
  {id:'new-bore',name:'New lock holes (drill a door for a lock)',matches:[],method:'task',minutes:120,includes:'Template, bore and latch holes, chisel the latch plate, install the lock.',watch:'Metal or fiberglass doors take longer.'},
  {id:'door-adjust',name:'Sticking door or latch adjustment',matches:[],method:'task',minutes:60,includes:'Tighten hinges, adjust strike, light plane or shim.',watch:'Settled frames may need more than an hour.'},
  {id:'assembly-small',name:'Furniture assembly, small (chair, nightstand, shelf)',matches:[],method:'task',minutes:60,includes:'Assemble one item and remove packaging to the customer bin.'},
  {id:'assembly-medium',name:'Furniture assembly, medium (dresser, desk, bookcase)',matches:['Furniture assembly'],method:'task',minutes:120,includes:'Assemble, anchor to the wall when the kit includes anchors.'},
  {id:'assembly-large',name:'Furniture assembly, large (wardrobe, storage bed)',matches:[],method:'task',minutes:180,includes:'Assemble, position and anchor.',watch:'Large pieces may need a second person.'},
  {id:'shelving',name:'Shelves (1 to 2 wall shelves)',matches:['Shelving and organizing'],method:'task',minutes:60,includes:'Find studs, level and mount customer-supplied shelves.',watch:'Plaster, brick or heavy loads.'},
  {id:'closet-system',name:'Closet organizer system',matches:[],method:'hourly',minutes:180,includes:'Install a customer-supplied closet kit.'},
  {id:'product-setup',name:'Household product setup',matches:['Household product setup'],method:'task',minutes:60,includes:'Unbox, set up and show the customer how to use it.'},
  {id:'hanging',name:'Pictures, mirrors or decor (up to 5 light items)',matches:['Lightweight hanging'],method:'task',minutes:60,includes:'Measure, level and hang with rated hardware.'},
  {id:'window-hardware',name:'Curtain rods or blinds (up to 2 windows)',matches:[],method:'task',minutes:60,includes:'Mount customer-supplied rods or blinds.'},
  {id:'drywall',name:'Small drywall patch (up to 6 in.)',matches:['Small drywall patch'],method:'task',minutes:120,includes:'Patch and first coats, plus the return trip to sand and finish. Paint is extra.',watch:'Water damage, wiring behind the wall, texture matching.'},
  {id:'caulk',name:'Tub or shower recaulk',matches:[],method:'task',minutes:120,includes:'Remove old caulk, clean, dry and lay a new bead.',watch:'Mold or soft spots behind the caulk line.'},
  {id:'moving',name:'Moving manageable items',matches:['Moving manageable items'],method:'hourly',minutes:120,includes:'Move items within the home or to the curb.'},
  {id:'small-jobs',name:'Several small jobs (honey-do list)',matches:['Several small jobs'],method:'hourly',minutes:120,includes:'Work through the customer list in priority order.'},
 ]),
 ...m('Accessibility help',[
  {id:'grab-bar',name:'Grab bar, first bar (drywall into studs)',matches:['Grab bar installation'],method:'task',minutes:60,includes:'Locate studs, mount customer-supplied bar, load test.',watch:'No stud where the customer wants it: use a rated anchor system.'},
  {id:'grab-bar-extra',name:'Each additional grab bar, same visit',matches:[],method:'task',minutes:30,includes:'Same as above, while already set up.'},
  {id:'grab-bar-tile',name:'Grab bar in tile or fiberglass',matches:[],method:'task',minutes:120,includes:'Diamond bit drilling, sealed mounting.',watch:'Cracked tile risk; explain before drilling.'},
  {id:'mobility-adjust',name:'Wheelchair and walker adjustments',matches:['Wheelchair & walker adjustments'],method:'task',minutes:60,includes:'Height, brakes, footrests, glides and loose hardware.'},
  {id:'lever-handles',name:'Lever door handles (up to 2 doors)',matches:['Lever door handles'],method:'task',minutes:60,includes:'Swap knobs for customer-supplied levers.'},
  {id:'closet-lower',name:'Lower a closet rod and shelf (per closet)',matches:['Lower closet rods & shelves'],method:'task',minutes:120,includes:'Remove, patch old holes, remount at reach height.'},
  {id:'bath-setup',name:'Bathroom setup (shower chair, hand-held shower, non-slip)',matches:['Bathroom safety setup'],method:'task',minutes:60,includes:'Install customer-supplied items and test.'},
  {id:'paths',name:'Clear, well-lit paths',matches:['Clear, well-lit paths'],method:'task',minutes:60,includes:'Plug-in or battery lights, cord covers, move trip hazards.'},
  {id:'handrail',name:'Tighten loose handrails',matches:['Tighten loose handrails'],method:'task',minutes:60,includes:'Re-secure brackets into solid framing.',watch:'Rotted wood or a rail that needs replacing.'},
  {id:'walkthrough',name:'Accessibility walk-through',matches:['Walk-through'],method:'task',minutes:60,includes:'Room-by-room list of easy fixes with time estimates.'},
 ]),
 ...m('Lawn care',[
  {id:'mow',name:'Mow, blow, trim and edge (standard lot)',matches:['Mowing','Mow, trim and blow-off','Recurring lawn care'],method:'flat',minutes:45,flatCents:4000,includes:'Mow, string-trim, edge walks and drive, blow off hard surfaces.',watch:'Over about 1/4 acre, overgrown first cuts, steep slopes or lots of obstacles: re-quote.'},
  {id:'trim-edge',name:'Trimming and edging only',matches:['Trimming and edging'],method:'flat',minutes:30,flatCents:4000,includes:'String-trim and edge, blow off.'},
  {id:'leaves',name:'Leaf cleanup',matches:['Leaf management'],method:'hourly',minutes:120,includes:'Blow, rake and bag or mulch leaves.',watch:'Bag disposal or yard-waste stickers are extra.'},
 ]),
 ...m('Yard & garden',[
  {id:'weeds',name:'Weed pulling',matches:['Weed pulling'],method:'hourly',minutes:120,includes:'Pull weeds from beds and walks, bag for yard waste.'},
  {id:'mulch-delivery',name:'Mulch pickup, delivery and spreading',matches:['Bulk or bagged mulch pickup, delivery & spreading'],method:'hourly',minutes:240,includes:'Supplier pickup, delivery, edge and spread. Customer pays the supplier directly.'},
  {id:'mulch-spread',name:'Spread mulch the customer already has',matches:['Spreading mulch'],method:'hourly',minutes:120,includes:'About 20 to 30 bags in two hours on prepared beds.'},
  {id:'bushes',name:'Plant small bushes (up to 2)',matches:['Planting small bushes'],method:'task',minutes:60,includes:'Dig, plant, backfill and water customer-supplied bushes.',watch:'Clay, roots or rocks slow digging.'},
  {id:'flowers',name:'Plant flowers (up to 2 flats)',matches:['Planting flowers'],method:'task',minutes:60,includes:'Plant and water customer-supplied flowers.'},
  {id:'bush-trim',name:'Trim small bushes (up to 4)',matches:['Small bush trimming'],method:'task',minutes:60,includes:'Shape and clean up clippings.'},
  {id:'bed-cleanup',name:'Garden-bed cleanup',matches:['Garden-bed cleanup'],method:'hourly',minutes:120,includes:'Cut back, weed, edge and haul to yard waste.'},
  {id:'yard-materials',name:'Move yard materials',matches:['Moving yard materials'],method:'hourly',minutes:120,includes:'Move stone, pavers, soil or debris on site.'},
 ]),
 ...m('Snow clearing',[
  {id:'snow-drive-walks',name:'Driveway and walks (2-car, up to 5 in.)',matches:['Driveway and walks'],method:'flat',minutes:60,flatCents:7000,includes:'Clear drive, front walk and steps.',watch:'Over 5 in., drifted or packed: talk price with the customer before starting.'},
  {id:'snow-drive',name:'Driveway only (2-car, up to 5 in.)',matches:['Residential driveway'],method:'flat',minutes:45,flatCents:6000,includes:'Clear the driveway apron to garage.'},
  {id:'snow-walks',name:'Sidewalks and walkways',matches:['Sidewalks and walkways'],method:'flat',minutes:30,flatCents:4000,includes:'Public walk, front walk and steps.'},
  {id:'snow-entry',name:'Accessible entry (ramp, steps, landing)',matches:['Accessible entry'],method:'flat',minutes:30,flatCents:4000,includes:'Clear and treat with customer-supplied ice melt.'},
 ]),
 ...m('Concrete pressure washing',[
  {id:'pw-drive',name:'Concrete driveway (2-car)',matches:['Concrete driveway'],method:'task',minutes:120,includes:'Surface clean and rinse.',watch:'Oil stains and rust may not come out fully.'},
  {id:'pw-walks',name:'Concrete walks',matches:['Concrete walks'],method:'task',minutes:60,includes:'Front walk and steps.'},
  {id:'pw-patio',name:'Concrete patio (up to 300 sq ft)',matches:['Concrete patio'],method:'task',minutes:90,includes:'Surface clean and rinse.'},
 ]),
 ...m('Cleanout & removal',[
  {id:'cleanout-hourly',name:'Sorting help before hauling',matches:['Garage cleanout','Basement cleanout','Storage-area cleanout'],method:'hourly',minutes:120,includes:'Sort keep, donate and haul piles with the customer. Hauling is priced by trailer load.'},
 ]),
 ...m('Farm hand services',[
  {id:'farm',name:'Farm help (planting, harvest, labor, cleanup)',matches:['Spring planting support','Fall harvest support','General farm labor','Seasonal farm cleanup','Other farm help'],method:'hourly',minutes:240,includes:'Hands-on labor directed by the farmer.'},
 ]),
];

/** Round planned minutes up to the billing step, with a one-hour floor for task-priced work. */
export function plannedBillMinutes(item:MenuItem,rates:Rates=liveDefaultRates):number{
 const floor=item.id==='grab-bar-extra'?30:60; // add-on done while already set up
 const base=Math.max(floor,item.minutes);
 return Math.ceil(base/rates.incrementMinutes)*rates.incrementMinutes;
}
export function menuPriceCents(item:MenuItem,program:'standard'|'community'='standard',rates:Rates=liveDefaultRates):number{
 if(item.method==='flat')return item.flatCents!;
 const rate=program==='community'?rates.communityCents:rates.standardCents;
 return Math.round(plannedBillMinutes(item,rates)*rate/60);
}
/** Visit total: hands-on work is lifted to the visit minimum; flat route visits are not. */
export function visitTotalCents(items:MenuItem[],program:'standard'|'community'='standard',rates:Rates=liveDefaultRates):number{
 const flat=items.filter(i=>i.method==='flat').reduce((s,i)=>s+menuPriceCents(i,program,rates),0);
 const timed=items.filter(i=>i.method!=='flat');
 if(!timed.length)return flat;
 const rate=program==='community'?rates.communityCents:rates.standardCents;
 const timedCents=timed.reduce((s,i)=>s+menuPriceCents(i,program,rates),0);
 return flat+Math.max(timedCents,Math.round(rates.minimumMinutes*rate/60));
}
const norm=(s:string)=>s.trim().toLocaleLowerCase('en-US');
export function menuItemFor(label:string):MenuItem|undefined{
 const key=norm(label);
 return jobMenu.find(i=>i.matches.some(x=>norm(x)===key))??jobMenu.find(i=>norm(i.name)===key);
}

// ---- Trailer loads (junk removal & cleanouts) ----
export const trailer={lengthFt:14,widthFt:6,heightFt:4,cubicYards:Math.round(14*6*4/27*10)/10};
export type LoadSize='eighth'|'quarter'|'half'|'threeQuarter'|'full';
/** Load labor = loading time; haul fee covers fuel, tie-down and the landfill trip. */
export const trailerLoads:{size:LoadSize;label:string;fraction:number;loadMinutes:number;example:string}[]=[
 {size:'eighth',label:'1/8 load',fraction:0.125,loadMinutes:60,example:'A few items: chair, mattress set, small pile of bags'},
 {size:'quarter',label:'1/4 load',fraction:0.25,loadMinutes:90,example:'Couch plus a few boxes, or one small room'},
 {size:'half',label:'1/2 load',fraction:0.5,loadMinutes:150,example:'One-car garage corner, small basement area'},
 {size:'threeQuarter',label:'3/4 load',fraction:0.75,loadMinutes:210,example:'Full room or most of a one-car garage'},
 {size:'full',label:'Full trailer',fraction:1,loadMinutes:270,example:'Two-car garage or full basement cleanout'},
];
export const haulFeeCents=3500;
/** Mixed household junk averages about 200 lb per cubic yard. Heavy debris is quoted separately. */
export const mixedJunkLbPerCubicYard=200;
/**
 * DeKalb County Landfill (WM), 18370 Somonauk Rd, DeKalb. Mon-Fri 7 AM-3 PM; charged by scale weight.
 * WM does not publish self-haul rates. Area reports (Nov 30 2026): $40-$75/ton for household
 * waste, small-load minimums reported around $100-$125, plus the $4.60/ton county host fee.
 * Planning uses the top of that range so estimates never lose money; replace with the scale-house
 * rate after the first trip and set confirmed=true.
 */
export const landfill={
 name:'DeKalb County Landfill (WM)',address:'18370 Somonauk Rd, DeKalb, IL 60115',phone:'866-676-7150',hours:'Mon-Fri, 7 AM-3 PM',
 perTonCents:8000 as number|null,      // $75/ton top of range + $4.60 host fee, rounded up
 minimumCents:10000 as number|null,    // reported small-load minimum, low end
 confirmed:false,checkedOn:'2026-11-30' as string|null,
};
/** Owner rule: a loaded truck and trailer must never exceed 4,000 lb of debris. */
export const maxLoadLb=4000;
export const heavyDebrisLbPerCubicYard=1000; // shingles, drywall scraps, dirt, concrete mix (planning average)
export function heavyDebrisMaxFraction():number{return Math.floor(maxLoadLb/(trailer.cubicYards*heavyDebrisLbPerCubicYard)*8)/8;}
export function estimatedLoadTons(fraction:number):number{
 return Math.round(trailer.cubicYards*fraction*mixedJunkLbPerCubicYard/2000*100)/100;
}
/** Smallest dump share charged on any job. */
export const disposalFloorCents=2500;
/**
 * Dump fee for one job. The landfill minimum is charged per truck trip, so small pickups are
 * stacked into one dump run and each job carries its weight share (never below the floor).
 * Pass perTrip=true when a job is hauled on its own trip.
 */
export function disposalCents(fraction:number,dump:{perTonCents:number|null;minimumCents:number|null}=landfill,perTrip=false):number|null{
 if(dump.perTonCents===null)return null;
 const byWeight=Math.max(Math.round(estimatedLoadTons(fraction)*dump.perTonCents),disposalFloorCents);
 return perTrip?Math.max(byWeight,dump.minimumCents??0):byWeight;
}
export function loadPrice(size:LoadSize,program:'standard'|'community'='standard',rates:Rates=liveDefaultRates,dump:{perTonCents:number|null;minimumCents:number|null}=landfill){
 const load=trailerLoads.find(l=>l.size===size)!;
 const rate=program==='community'?rates.communityCents:rates.standardCents;
 const laborCents=Math.round(load.loadMinutes*rate/60);
 const disposal=disposalCents(load.fraction,dump);
 return {load,laborCents,haulCents:haulFeeCents,disposalCents:disposal,totalCents:disposal===null?null:laborCents+haulFeeCents+disposal,beforeDisposalCents:laborCents+haulFeeCents,tons:estimatedLoadTons(load.fraction)};
}
/** Illinois landfill bans and special items: never mixed into a regular load price. */
export const specialItems=[
 {name:'TVs, computers and other electronics',note:'Banned from Illinois landfills. Take to an e-waste drop-off; charge any drop-off fee.'},
 {name:'Tires',note:'Banned from Illinois landfills as whole tires. Tire shop or recycler fee, passed through.'},
 {name:'Yard waste',note:'Banned from regular landfill trash. Separate yard-waste load.'},
 {name:'Fridges, freezers, AC units',note:'Need refrigerant removal. Recycler or scrap fee, passed through.'},
 {name:'Paint, chemicals, batteries',note:'Not accepted. Customer uses county household hazardous waste events.'},
 {name:'Shingles, concrete, dirt, brick',note:'Heavy debris: quote by weight. Never exceed 4,000 lb per trip; at about 1,000 lb per cubic yard that is roughly 1/4 trailer. Split into more trips.'},
];

/** Junk removal tasks start at a trailer-load price (flat per job, dump share included). */
const loadItem=(id:string,name:string,matches:string[],size:LoadSize,includes:string,watch?:string):MenuItem=>{const p=loadPrice(size);return {id,service:'Cleanout & removal',name,matches,method:'flat',minutes:p.load.loadMinutes,flatCents:p.totalCents??p.beforeDisposalCents,includes,...(watch?{watch}:{})};};
jobMenu.push(
 loadItem('junk-single','Single-item pickup (1/8 trailer)',['Single-item pickup'],'eighth','Carry out, load, haul and dump share for one or two items.','Fridges, TVs, tires: special handling.'),
 loadItem('junk-furniture','Furniture or mattress removal (1/4 trailer)',['Furniture & mattress removal'],'quarter','A couch plus a few pieces, or a mattress set and frame.'),
 loadItem('junk-half','Junk removal, half trailer',['Junk removal & haul-away'],'half','Load, haul and dump share. Re-size on site before loading.','Heavy debris: no more than about 1/4 trailer per trip (4,000 lb rule).'),
 loadItem('junk-full','Cleanout, full trailer',['Move-out & estate cleanout'],'full','Full load, haul and dump. Add sorting time by the hour if needed.'),
);
