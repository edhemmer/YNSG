import {seasonalCategoryRank} from '../site/seasonal-services.js';
import {choicesFromUrl,readServiceSelection,saveServiceSelection,clearServiceSelection} from '../site/service-selection.js';
import {serviceCatalog} from '../site/service-catalog.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {webcrypto} from 'node:crypto';
import {JSDOM} from 'jsdom';
import {cityPostalPicker} from '../site/city-postal-codes.js';
import {addressCheck} from '../site/address-check.js';
import {bookingJourney} from '../site/booking-journey.js';
import {requestRecovery} from '../site/request-recovery.js';
const html=readFileSync(new URL('../site/pages/form.html',import.meta.url),'utf8');
const source=readFileSync(new URL('../site/main.js',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
function harness(outcomes=[],query='',saved=null,pickerJobs=[]){
 const dom=new JSDOM(html,{url:'https://example.invalid/request'+query}),w=dom.window,form=w.document.querySelector('form'),bodies=[];
 if(pickerJobs.length)saveServiceSelection(w.sessionStorage,pickerJobs);
 if(saved){const recovery=requestRecovery(w.sessionStorage);assert.equal(saved.kind==='pending'?recovery.savePending(saved.data):recovery.saveDraft(saved.data),true);}
 runInNewContext(source,{document:w.document,window:w,location:w.location,sessionStorage:w.sessionStorage,FormData:w.FormData,CustomEvent:w.CustomEvent,Event:w.Event,URLSearchParams,crypto:webcrypto,seasonalCategoryRank,choicesFromUrl,readServiceSelection,saveServiceSelection,clearServiceSelection,serviceCatalog,cityPostalPicker,addressCheck,bookingJourney,requestRecovery,matchMedia:()=>({matches:true}),deliverRequest:async data=>{bodies.push(JSON.stringify(data));const result=outcomes.shift();if(result instanceof Error)throw result;return {id:'11111111-1111-4111-8111-111111111111'};}});
 const click=s=>form.querySelector(s).click(),stage=()=>Number(form.querySelector('[data-stage]:not([hidden])').dataset.stage);
 return {dom,w,form,bodies,click,stage,choose:(task='Furniture assembly')=>[...form.querySelectorAll('.service-option')].find(label=>label.textContent.trim()===task).querySelector('input').click(),details:()=>{form.querySelector('input[name=ownsProperty][value=Yes]').checked=true;for(const [id,value] of Object.entries({name:'Synthetic customer',phone:'5550100999',email:'synthetic@example.invalid',street:'100 Synthetic Street',city:'DeKalb',postalCode:'60115'})){form.querySelector('#'+id).value=value;if(id==='city')form.querySelector('#city').dispatchEvent(new w.Event('change',{bubbles:true}));}},submit:async()=>{form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await new Promise(resolve=>setImmediate(resolve));}};
}
test('real service selection and guide preserve an identical request through uncertain delivery and retry',async()=>{
 const h=harness([Error('timeout'),true]);h.choose();h.click('#booking-services-next');assert.equal(h.stage(),2);
 // The picker dispatches this after explicitly clearing any previous hold.
 h.click('#calendar-clear');h.form.dispatchEvent(new h.w.CustomEvent('appointment-selection-changed'));h.details();await h.submit();
 assert.equal(h.bodies.length,1);assert.equal(h.form.dataset.deliveryUnknown,'true');assert.equal(h.form.querySelector('#name').disabled,true);assert.equal(h.form.querySelector('button[type=submit]').disabled,false);
 h.click('[data-booking-back="2"]');assert.equal(h.stage(),3);await h.submit();assert.equal(h.bodies[1],h.bodies[0]);assert.equal(h.form.hidden,true);assert.deepEqual(readServiceSelection(h.w.sessionStorage),[]);assert.equal(h.w.document.querySelector('#form-success').hidden,false);
 const body=JSON.parse(h.bodies[0]);assert.equal(body.services.length,1);assert.equal(body.appointmentSelection.start,null);assert.equal(body.appointmentHold,null);h.dom.window.close();
});
test('clearing saved details returns to services and final send validates required customer details',async()=>{
 const h=harness();h.choose();h.click('#booking-services-next');h.click('#calendar-clear');await h.submit();assert.equal(h.bodies.length,0);assert.equal(h.stage(),3);
 h.details();h.form.querySelector('#name').dispatchEvent(new h.w.Event('input',{bubbles:true}));assert.equal(h.form.querySelector('#clear-draft').hidden,false);
 h.click('#clear-draft');assert.equal(h.stage(),1);assert.equal(h.form.querySelector('#name').value,'');assert.equal(h.w.document.activeElement.id,'service-heading');h.click('#booking-services-next');assert.equal(h.stage(),1);h.dom.window.close();
});
test('Something else requires a meaningful note before time selection, and job selection stays bounded',()=>{
 const h=harness(),choices=[...h.form.querySelectorAll('.service-option input')];choices.at(-1).click();h.click('#booking-services-next');assert.equal(h.stage(),1);assert.equal(h.form.querySelector('#description').required,true);
 h.form.querySelector('#description').value='Synthetic custom task';h.click('#booking-services-next');assert.equal(h.stage(),2);h.click('[data-booking-back="1"]');for(const input of choices.slice(0,20))input.click();assert.equal(h.form.querySelectorAll('.service-option input:checked').length,15);assert.match(h.form.querySelector('#form-message').textContent,/up to 15/);h.dom.window.close();
});

test('combined booking review names each selected job from the shared catalog before one submission',async()=>{
 const h=harness([true]);h.choose('Furniture assembly');h.choose('Mowing');h.click('#booking-skip-time');
 const review=h.form.querySelector('#booking-summary');assert.equal(review.querySelectorAll('li').length,2);assert.match(review.textContent,/Help around the home: Furniture assembly/);assert.match(review.textContent,/Lawn care: Mowing/);assert.match(review.textContent,/One combined request/);h.details();await h.submit();assert.equal(h.bodies.length,1);const body=JSON.parse(h.bodies[0]);assert.equal(body.services.length,2);for(const item of body.services)assert.ok(serviceCatalog[item.service].includes(item.task));h.dom.window.close();
});

test('homepage categories open exact groups without selecting unrequested jobs',async()=>{
 const h=harness([], '?category=Lawn+care&category=Help+around+the+home&category=Invalid');
 await new Promise(resolve=>h.w.setTimeout(resolve,0));
 assert.equal(h.form.querySelectorAll('.request-category[open]').length,2);
 assert.equal(h.form.querySelectorAll('.service-option input:checked').length,0);
 h.click('#booking-services-next');assert.equal(h.stage(),1);assert.equal(h.bodies.length,0);h.dom.window.close();
});

test('exact homepage jobs arrive selected, reject invalid tasks and remain one request',()=>{
 const query=new URLSearchParams();query.append('job',JSON.stringify({service:'Lawn care',task:'Mowing'}));query.append('job',JSON.stringify({service:'Help around the home',task:'Furniture assembly'}));query.append('job',JSON.stringify({service:'Lawn care',task:'Invented task'}));query.append('job','broken');const h=harness([], '?'+query);assert.equal(h.form.querySelectorAll('.service-option input:checked').length,2);assert.match(h.form.querySelector('#selected-service-list').textContent,/Furniture assembly/);assert.equal(h.stage(),2);assert.match(h.form.querySelector('#time-heading').textContent,/When should we come/);h.click('#calendar-clear');assert.equal(h.stage(),3);assert.match(h.form.querySelector('#booking-summary').textContent,/2 jobs/);h.dom.window.close();
});

test('job handoff merges drafts but cannot alter an uncertain submission',()=>{
 const data={description:'Saved work',name:'Synthetic',phone:'5550100999',email:'synthetic@example.invalid',street:'100 Synthetic Street',city:'DeKalb',postalCode:'60115',communityRate:'No',services:[{service:'Lawn care',task:'Mowing'}],requestKey:'11111111-1111-4111-8111-111111111111'};
 const query='?'+new URLSearchParams({job:JSON.stringify({service:'Help around the home',task:'Furniture assembly'})});
 for(const kind of ['draft','pending']){const h=harness([],query,{kind,data});assert.equal(h.form.querySelectorAll('.service-option input:checked').length,kind==='draft'?2:1);if(kind==='pending'){assert.equal(h.form.dataset.deliveryUnknown,'true');assert.equal(h.form.querySelector('#name').disabled,true);assert.doesNotMatch(h.form.querySelector('#selected-service-list').textContent,/Furniture assembly/);}h.dom.window.close();}
});

test('browser selections reach the main request and clearing details clears browsing choices',()=>{
 const jobs=[{service:'Lawn care',task:'Leaf management'}],h=harness([], '',null,jobs);assert.equal(h.form.querySelectorAll('.service-option input:checked').length,1);h.details();h.form.querySelector('#name').dispatchEvent(new h.w.Event('input',{bubbles:true}));assert.equal(readServiceSelection(h.w.sessionStorage).length,1);h.click('#clear-draft');assert.deepEqual(readServiceSelection(h.w.sessionStorage),[]);h.dom.window.close();
});

test('sidebar handoff continues at time, edits jobs deliberately and keeps the optional note with final details',()=>{
 const h=harness([], '?'+new URLSearchParams({job:JSON.stringify({service:'Lawn care',task:'Mowing'})}));assert.equal(h.stage(),2);assert.equal(h.form.querySelector('[data-booking-step="2"]').getAttribute('aria-current'),'step');assert.equal(h.form.querySelector('[data-booking-step="1"] span').textContent,'✓');assert.equal(h.form.querySelector('#booking-summary').hidden,false);assert.match(h.form.querySelector('#booking-summary').textContent,/Your selected jobs/);h.click('.booking-edit-jobs');assert.equal(h.stage(),1);assert.equal(h.form.querySelectorAll('.service-option input:checked').length,1);h.click('#booking-services-next');assert.equal(h.stage(),2);h.click('#calendar-clear');assert.equal(h.stage(),3);assert.ok(h.form.querySelector('[data-stage="3"]').contains(h.form.querySelector('#description')));h.dom.window.close();
});
test('preselected Something else asks only for its missing note, with an explicit route to edit jobs',()=>{
 const h=harness([], '?'+new URLSearchParams({job:JSON.stringify({service:'Something else',task:'Describe below'})}));assert.equal(h.stage(),1);assert.equal(h.form.querySelector('#service-picker').hidden,true);assert.match(h.form.querySelector('#service-heading').textContent,/note about/);h.form.querySelector('#description').value='A small job to review together.';h.click('#booking-services-next');assert.equal(h.stage(),2);h.click('.booking-edit-jobs');assert.equal(h.form.querySelector('#service-picker').hidden,false);h.dom.window.close();
});

test('every public booking category has a visible service title and reachable job choices',()=>{
 const h=harness(),form=h.form;
 const groups=[...form.querySelectorAll('.request-category')];
 assert.equal(groups.length,Object.keys(serviceCatalog).length);
 assert.deepEqual(groups.map(group=>group.querySelector('summary strong').textContent.trim()).sort(),
  ['Home jobs','Accessibility help','Lawn care','Yard & garden','Snow clearing','Concrete pressure washing','Cleanout & removal','Farm hand services','Something else'].sort());
 for(const group of groups){
  const label=group.querySelector('summary strong');
  assert.ok(label&&label.textContent.trim()&&label.textContent!=='undefined','Every category requires a visible label');
  assert.equal(group.querySelector('.category-action').textContent,'View jobs');
  assert.ok(group.querySelectorAll('.service-option input').length>0,'A category must contain actual job choices');
  group.querySelector('summary').click();
  assert.equal(group.open,true,'Each category opens when tapped');
 }
 const cleanout=groups.find(group=>group.querySelector('summary strong').textContent==='Cleanout & removal');
 cleanout.querySelector('.service-option input').click();
 assert.match(form.querySelector('#service-count').textContent,/1 job selected/);
 assert.equal(cleanout.querySelectorAll('input:checked').length,1);
 h.dom.window.close();
});
test('mobile category layout keeps one-line View jobs and room for long category titles',()=>{
 const css=readFileSync(new URL('../site/booking.css',import.meta.url),'utf8');
 assert.match(css,/grid-template-columns:minmax\(0,1fr\) auto 24px/);
 assert.match(css,/\.booking-card \.request-category > summary \.category-action\{[\s\S]*?white-space:nowrap/);
});
test('a customer can skip the job list, describe the work, go straight to contact details and send without the optional owner answer',async()=>{
 const h=harness([true]);
 h.click('#booking-skip-time');assert.equal(h.stage(),1);assert.match(h.form.querySelector('#form-message').textContent,/describe what you need/);
 h.form.querySelector('#description').value='Short';h.click('#booking-skip-time');assert.equal(h.stage(),1);
 h.form.querySelector('#description').value='Hang two synthetic shelves in the garage';h.click('#booking-skip-time');assert.equal(h.stage(),3);
 h.details();for(const input of h.form.querySelectorAll('input[name=ownsProperty]'))input.checked=false;
 await h.submit();assert.equal(h.bodies.length,1);
 const body=JSON.parse(h.bodies[0]);assert.deepEqual(body.services,[{service:'Something else',task:'Describe below'}]);assert.equal(body.description,'Hang two synthetic shelves in the garage');assert.equal(Object.hasOwn(body,'preferredTime')?body.preferredTime:'','');assert.ok(!body.ownsProperty);
 h.dom.window.close();
});
test('the primary step-one button goes straight to contact details and picking a time stays available',()=>{
 const h=harness();h.choose('Mowing');
 assert.match(h.form.querySelector('#booking-skip-time').textContent,/Next: Your contact info/);assert.ok(h.form.querySelector('#booking-skip-time').classList.contains('button-dark'));
 h.click('#booking-services-next');assert.equal(h.stage(),2);h.click('[data-booking-back="1"]');h.click('#booking-skip-time');assert.equal(h.stage(),3);
 assert.equal(h.form.querySelector('input[name=ownsProperty]').required,false);
 h.dom.window.close();
});
test('popular job buttons tick the same job as the full list and show when picked',()=>{
 const h=harness(),chip=[...h.form.querySelectorAll('.quick-job')].find(b=>b.textContent==='Junk removal');
 assert.ok(chip);chip.click();assert.equal(chip.getAttribute('aria-pressed'),'true');
 assert.match(h.form.querySelector('#selected-service-list').textContent,/Junk removal & haul-away/);
 chip.click();assert.equal(chip.getAttribute('aria-pressed'),'false');assert.equal(h.form.querySelectorAll('#selected-service-list li').length,0);
 assert.equal(h.form.querySelectorAll('.quick-job').length,4);
 h.dom.window.close();
});
