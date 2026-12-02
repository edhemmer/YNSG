import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizeSnow} from '../apps/web/lib/snow-watch.ts';
import {snowAlertMessage} from '../apps/web/lib/snow-watch-worker.ts';

const now=new Date('2026-12-02T15:00:00Z'); // 9 AM Central, Dec 2
const forecast=(periods:{startTime:string;shortForecast:string;chance:number|null}[])=>({properties:{periods:periods.map((p,i)=>({number:i+1,name:'P'+i,startTime:p.startTime,shortForecast:p.shortForecast,probabilityOfPrecipitation:{unitCode:'wmoUnit:percent',value:p.chance}}))}});
const grid=(values:{validTime:string;value:number}[])=>({properties:{updateTime:'2026-12-02T14:30:00+00:00',snowfallAmount:{uom:'wmoUnit:mm',values}}});

test('a 3-inch storm tomorrow is "likely" and names the day',()=>{
 const f=summarizeSnow(grid([{validTime:'2026-12-03T12:00:00+00:00/PT6H',value:76.2}]),forecast([{startTime:'2026-12-03T06:00:00-06:00',shortForecast:'Snow',chance:90}]),now);
 assert.equal(f.level,'likely');assert.equal(f.days[1]!.label,'Tomorrow');assert.equal(f.days[1]!.inches,3);assert.equal(f.days[1]!.chance,90);
 assert.match(f.headline,/tomorrow: about 3 in\. Your 2-inch trigger is likely/);assert.equal(f.stormKey,'2026-12-03:likely');
});
test('a high chance of light snow is a heads-up, not a trigger',()=>{
 const f=summarizeSnow(grid([{validTime:'2026-12-02T18:00:00+00:00/PT6H',value:5}]),forecast([{startTime:'2026-12-02T12:00:00-06:00',shortForecast:'Chance Snow Showers',chance:60}]),now);
 assert.equal(f.level,'possible');assert.match(f.headline,/Snow possible today: under 1 in\., 60% chance/);
});
test('rain and no snowfall is clear; snowfall crossing midnight lands on both days',()=>{
 assert.equal(summarizeSnow(grid([]),forecast([{startTime:'2026-12-02T12:00:00-06:00',shortForecast:'Rain',chance:80}]),now).level,'none');
 const f=summarizeSnow(grid([{validTime:'2026-12-03T04:00:00+00:00/PT4H',value:50.8}]),forecast([]),now); // 10 PM to 2 AM Central
 assert.equal(f.days[0]!.inches,1);assert.equal(f.days[1]!.inches,1);
 assert.throws(()=>summarizeSnow({},forecast([]),now),/WEATHER_UNAVAILABLE/);
});
test('owner email lists every on-call client with address, phone and price',()=>{
 const f=summarizeSnow(grid([{validTime:'2026-12-03T12:00:00+00:00/PT6H',value:76.2}]),forecast([]),now);
 const m=snowAlertMessage(f,[{job:'a',name:'Pat <Sample>',address:'1 Test St, DeKalb',phone:'815-555-0100',perVisitCents:7000,lastCleared:null},{job:'b',name:'Lee',address:'2 Test St, DeKalb',phone:null,perVisitCents:6000,lastCleared:null}],'owner@example.invalid','https://app.example.invalid/?section=Dashboard#snow-watch');
 assert.equal(m.subject,'Snow coming: 2 on-call clients');assert.match(m.body,/Pat <Sample> · 1 Test St, DeKalb · 815-555-0100 · \$70\.00\/visit/);
 assert.doesNotMatch(m.html!,/<Sample>/);assert.match(m.html!,/\$130\.00 per full round/);
});
