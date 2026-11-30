import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {jobMenu,menuItemFor,menuPriceCents,plannedBillMinutes,visitTotalCents,loadPrice,trailer,estimatedLoadTons,disposalCents,landfill,liveDefaultRates,maxLoadLb,heavyDebrisMaxFraction} from '../apps/web/lib/job-menu.ts';
import {calculateEstimate,startingLines,lineCents,type EstimateLine} from '../apps/web/lib/estimate-math.ts';

const catalogSource=readFileSync(new URL('../site/service-catalog.js',import.meta.url),'utf8');
const catalog=Function(catalogSource.replace('export const serviceCatalog =','return'))() as Record<string,string[]>;

test('every bookable catalog task has a menu price except cleanout hauling and free-form requests',()=>{
 for(const [service,tasks] of Object.entries(catalog)){
  if(service==='Something else')continue;
  for(const task of tasks){
   if(task==='Manageable household item removal')continue; // priced by trailer load
   assert.ok(menuItemFor(task),`${service} / ${task} needs a menu item`);
  }
 }
 assert.equal(new Set(jobMenu.map(i=>i.id)).size,jobMenu.length);
});
test('one hour is the base: task prices use $70 standard and $45 Community',()=>{
 const lock=menuItemFor('Door hardware')!;
 assert.equal(plannedBillMinutes(lock),60);
 assert.equal(menuPriceCents(lock),7000);
 assert.equal(menuPriceCents(lock,'community'),4500);
 const patio=menuItemFor('Concrete patio')!;
 assert.equal(plannedBillMinutes(patio),90);
 assert.equal(menuPriceCents(patio),10500);
});
test('mowing is $40 flat for mow, blow, trim and edge, and is not stretched to the visit minimum',()=>{
 const mow=menuItemFor('Mow, trim and blow-off')!;
 assert.equal(mow.method,'flat');
 assert.equal(menuPriceCents(mow),4000);
 assert.equal(menuPriceCents(mow,'community'),4000);
 assert.equal(visitTotalCents([mow]),4000);
});
test('hands-on work keeps the 2-hour visit minimum',()=>{
 const lock=menuItemFor('Smart lock installation')!;
 assert.equal(visitTotalCents([lock]),14000);
 assert.equal(visitTotalCents([lock],'community'),9000);
 assert.equal(visitTotalCents([lock,menuItemFor('Lightweight hanging')!,menuItemFor('Household product setup')!]),21000);
});
test('trailer loads: 12.4 cubic yards, labor plus haul plus planning dump fee, 4,000 lb cap',()=>{
 assert.equal(trailer.cubicYards,12.4);
 assert.equal(estimatedLoadTons(1),1.24);
 const half=loadPrice('half');
 assert.equal(half.laborCents,17500);assert.equal(half.haulCents,3500);
 assert.equal(half.disposalCents,4960,'0.62 ton x $80; the $100 landfill minimum is per trip, not per job');
 assert.equal(half.totalCents,25960);
 assert.equal(loadPrice('eighth').disposalCents,2500,'single items carry the dump-share floor');
 assert.equal(loadPrice('eighth').totalCents,7000+3500+2500);
 assert.equal(loadPrice('full').disposalCents,9920);
 assert.equal(disposalCents(0.125,landfill,true),10000,'a job hauled on its own trip pays the trip minimum');
 assert.equal(menuItemFor('Single-item pickup')!.flatCents,13000);
 assert.equal(menuItemFor('Junk removal & haul-away')!.method,'flat');
 assert.ok(estimatedLoadTons(1)*2000<=maxLoadLb,'a full trailer of mixed junk stays under 4,000 lb');
 assert.equal(heavyDebrisMaxFraction(),0.25);
 assert.equal(landfill.confirmed,false);
});
test('dump fee is added automatically once a rate is recorded, never below the minimum',()=>{
 const dump={perTonCents:6000,minimumCents:2500};
 assert.equal(disposalCents(1,dump),7440);
 assert.equal(disposalCents(0.125,dump),2500);assert.equal(disposalCents(0.125,dump,true),2500);
 assert.equal(loadPrice('full','standard',liveDefaultRates,dump).totalCents,31500+3500+7440);
});
test('estimate: owner can price any task by hours or as a project price and skip the minimum',()=>{
 const lines:EstimateLine[]=[
  {key:'a',description:'Door lock',method:'hours',minutes:60,price:''},
  {key:'b',description:'Hang shelf',method:'hours',minutes:60,price:''},
 ];
 assert.equal(calculateEstimate(lines,7000,1,120,true)!.totalCents,14000);
 const ninety=[{...lines[0]!,minutes:90}];
 assert.equal(calculateEstimate(ninety,7000,1,120,false)!.totalCents,10500,'charge 1.5 hours instead of 2');
 assert.equal(calculateEstimate(ninety,7000,1,120,true)!.totalCents,14000);
 const project=[{...lines[0]!,method:'price' as const,price:'95'},lines[1]!];
 assert.equal(calculateEstimate(project,7000,1,120,true)!.totalCents,9500+14000,'minimum only applies to hourly tasks');
 assert.equal(lineCents({key:'x',description:'Bad',method:'price',minutes:60,price:'abc'},7000),null);
 assert.equal(calculateEstimate([{key:'x',description:'Bad',method:'price',minutes:60,price:'abc'}],7000,1,120,true),null);
});
test('estimate starts from the menu for requested tasks',()=>{
 const lines=startingLines(['Mow, trim and blow-off','Smart lock installation','Something unusual'],false);
 assert.equal(lines[0]!.method,'price');assert.equal(lines[0]!.price,'40.00');
 assert.equal(lines[1]!.method,'hours');assert.equal(lines[1]!.minutes,60);
 assert.equal(lines[2]!.description,'Something unusual');assert.equal(lines[2]!.minutes,60);
});
