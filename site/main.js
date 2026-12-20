import {seasonalCategoryRank} from './seasonal-services.js';
import {choicesFromUrl,readServiceSelection,saveServiceSelection,clearServiceSelection} from './service-selection.js';
import {serviceCatalog} from './service-catalog.js';
import {cityPostalPicker} from './city-postal-codes.js';
import {deliverRequest} from './request-delivery.js';
import {requestRecovery} from './request-recovery.js';
import {bookingJourney} from './booking-journey.js';
import {addressCheck} from './address-check.js';
function requestErrorMessage(error){
  const approved=new Set([
    'Please check the form and try again.',
    'That time is no longer available. Please choose another time.',
    'Please check your appointment selection, or send your request without a time.',
    'Please refresh the page before sending your request.',
    'Please choose at least one job.',
    'Please check the required fields and try again.',
    'Please check your selected services and required fields.',
    'Please wait before sending another request, or call or text 815-680-1775.',
    'This request changed while it was sending. Refresh the page before sending the updated details.',
    'We could not verify that your request was saved. Try again with the same details, or call or text 815-680-1775.',
    'The form is temporarily unavailable. Please call or text 815-680-1775.'
  ]);
  const message=typeof error==='string'?error:error?.message;
  return approved.has(message)?message:'We could not confirm that your request was sent. Try again with the same details, or call or text 815-680-1775.';
}
// End public error helper.
const tasks = serviceCatalog;
// getRandomValues supports older iPhone browsers that do not yet expose randomUUID.
function newRequestKey(){
  if(typeof crypto.randomUUID==='function')return crypto.randomUUID();
  const bytes=crypto.getRandomValues(new Uint8Array(16));
  bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  const value=[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('');
  return `${value.slice(0,8)}-${value.slice(8,12)}-${value.slice(12,16)}-${value.slice(16,20)}-${value.slice(20)}`;
}
const form = document.querySelector('#request-form');
if(form){
  const groups = form.querySelector('#service-groups');
  const categoryGroups = new Map();
  const checkboxes = new Map();
  const list = form.querySelector('#selected-service-list');
  const summary = form.querySelector('#selected-services');
  const description = form.querySelector('#description');
  const message = form.querySelector('#form-message');
  const selected = new Map();
  let tabStorage;try{tabStorage=sessionStorage;}catch{}
  const key = (service, task) => `${service}::${task}`;
  const refresh = () => {
    list.replaceChildren();
    for(const {service,task} of selected.values()){
      const item = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = service === 'Something else' ? 'Something else' : `${service}: ${task}`;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'remove-service';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label',`Remove ${label.textContent}`);
      remove.addEventListener('click',()=>{selected.delete(key(service,task));refresh();saveDraft();form.querySelector('#service-count').focus();});
      item.append(label,remove);
      list.append(item);
    }
    summary.hidden = selected.size === 0;
    for(const [id,checkbox] of checkboxes) checkbox.checked=selected.has(id);
    for(const [service,group] of categoryGroups){
      const count=[...selected.values()].filter(item=>item.service===service).length;
      group.querySelector('.category-count').textContent=count ? `${count} selected` : '';
    }
    form.querySelector('#service-count').textContent=selected.size ? `${selected.size} ${selected.size===1?'job':'jobs'} selected.` : 'No jobs ticked yet. That’s fine if you described the job above.';
    description.required = [...selected.values()].some(x=>x.service === 'Something else');
    form.querySelector('label[for="description"] .optional').textContent=description.required?'Required for another job':'Optional';
    description.minLength = description.required ? 10 : 0;
    description.placeholder = description.required ? 'Tell us what you need done.' : 'A short note is fine.';
    form.dispatchEvent(new CustomEvent('request-services-changed'));
    form.querySelector('#water-note').hidden = ![...selected.values()].some(x=>x.service === 'Concrete pressure washing');
    form.querySelector('#farm-day-note').hidden = ![...selected.values()].some(x=>x.service === 'Farm hand services');
  };
  const names={'Help around the home':'Home jobs','Accessibility help':'Accessibility help','Lawn care':'Lawn care','Yard & garden':'Yard & garden','Snow clearing':'Snow clearing','Concrete pressure washing':'Concrete pressure washing','Cleanout & removal':'Cleanout & removal','Farm hand services':'Farm hand services','Something else':'Something else'};
  for(const [service,jobs] of Object.entries(tasks).sort(([a],[b])=>seasonalCategoryRank(a)-seasonalCategoryRank(b))){
    const group=document.createElement('details');
    group.className='request-category';
    group.open=false;
    const heading=document.createElement('summary');
    const title=document.createElement('strong');title.textContent=names[service]||service;
    const count=document.createElement('span');count.className='category-count';count.textContent='';
    const action=document.createElement('span');action.className='category-action';action.textContent='View jobs';
    heading.append(title,count,action);
    group.addEventListener('toggle',()=>{action.textContent=group.open?'Hide jobs':'View jobs';});
    const choices=document.createElement('div');choices.className='request-category-jobs';
    for(const task of jobs){
      const label=document.createElement('label');label.className='service-option';
      const checkbox=document.createElement('input');checkbox.type='checkbox';
      checkboxes.set(key(service,task),checkbox);
      checkbox.addEventListener('change',()=>{
        if(checkbox.checked){
          if(selected.size>=15){checkbox.checked=false;message.textContent='Please choose up to 15 jobs. You can add more in the note below.';message.focus();return;}
          selected.set(key(service,task),{service,task});
        }else selected.delete(key(service,task));
        message.textContent='';refresh();
      });
      label.append(checkbox,document.createTextNode(service==='Something else'?'Describe another job below':task));choices.append(label);
    }
    group.append(heading,choices);groups.append(group);categoryGroups.set(service,group);
  }
  form.querySelector('#service-count').tabIndex=-1;
  // One-tap shortcuts to the most requested jobs; each toggles the same checkbox as the full list.
  const quick=form.querySelector('#quick-jobs');
  if(quick){
    const popular=[['Several small jobs','Help around the home','Several small jobs'],['Junk removal','Cleanout & removal','Junk removal & haul-away'],['Leaf cleanup','Lawn care','Leaf management'],['Grab bars & accessibility','Accessibility help','Grab bar installation']];
    const chips=[];
    for(const [label,service,task] of popular){
      const box=checkboxes.get(key(service,task));if(!box)continue;
      const chip=document.createElement('button');chip.type='button';chip.className='quick-job';chip.textContent=label;chip.setAttribute('aria-pressed','false');
      chip.addEventListener('click',()=>box.click());
      chips.push([chip,service,task]);quick.append(chip);
    }
    const sync=()=>{for(const [chip,service,task] of chips)chip.setAttribute('aria-pressed',String(selected.has(key(service,task))));};
    form.addEventListener('request-services-changed',sync);sync();
  }
  // "Leave your number" opens the short call-back form instead of this one.
  for(const link of document.querySelectorAll('[data-open-callback]'))link.addEventListener('click',event=>{
    const box=document.querySelector('#request-callback details');if(!box)return;
    event.preventDefault();box.open=true;box.scrollIntoView?.({block:'start',behavior:'smooth'});box.querySelector('input')?.focus({preventScroll:true});
  });
  const choose=(service,task='')=>{
    if(!Object.hasOwn(tasks,service))return;
    categoryGroups.get(service).open=true;
    const chosen=task && tasks[service].includes(task) ? task : (service==='Something else'?'Describe below':'');
    if(chosen && selected.size<15)selected.set(key(service,chosen),{service,task:chosen});
    refresh();
  };
  refresh();
  const params=new URLSearchParams(location.search);
  function chooseLinkedJobs(){
    const choices=params.has('job')?choicesFromUrl(params):readServiceSelection(tabStorage);
    for(const item of choices)choose(item.service,item.task);
  }
  choose(params.get('service') || '',params.get('task') || '');
  chooseLinkedJobs();
  // Category hints open choices without inventing a job or consent.
  for(const category of params.getAll('category').slice(0,6)){
    if(categoryGroups.has(category))categoryGroups.get(category).open=true;
  }
  document.querySelectorAll('[data-service]').forEach(link=>link.addEventListener('click',event=>{
    const section=document.querySelector('#request');
    if(!section) return;
    event.preventDefault();
    choose(link.dataset.service,link.dataset.task || '');saveDraft();
    section.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    setTimeout(()=>categoryGroups.get(link.dataset.service)?.querySelector('summary').focus({preventScroll:true}),350);
  }));
  let requestKey='', requestFingerprint='',sending=false,pendingSubmission=null;
  const recovery=requestRecovery(tabStorage),recovered=recovery.read();
  const draftNote=form.querySelector('#draft-note'),clearDraft=form.querySelector('#clear-draft');
  cityPostalPicker(form);
  const contactFields=['description','name','phone','email','street','city','postalCode','leadSource','referredBy'];
  // "Who sent you?" shows only for a friend or realtor referral; a hidden answer is never sent.
  const referralField=form.querySelector('#referral-field'),referral=form.querySelector('#referredBy'),source=form.querySelector('#leadSource');
  const showReferral=()=>{if(!referralField||!source)return;const on=['Friend, family or neighbor','Realtor or property manager'].includes(source.value);referralField.hidden=!on;referral.disabled=!on;if(!on)referral.value='';};
  if(referralField&&referral&&typeof source?.addEventListener==='function'){
   source.addEventListener('change',showReferral);
   // Reset puts the source back to its blank default, so the referral box hides with it.
   form.addEventListener('reset',()=>{referralField.hidden=true;referral.disabled=true;referral.value='';});
   showReferral();
  }
  function saveDraft(){
    if(pendingSubmission||form.hidden)return;
    const data=Object.fromEntries(new FormData(form));
    const draft=Object.fromEntries(contactFields.map(name=>[name,data[name]||'']));
    draft.communityRate=data.communityRate||'No';draft.ownsProperty=data.ownsProperty==='Yes'||data.ownsProperty==='No'?data.ownsProperty:'';draft.services=[...selected.values()];
    saveServiceSelection(tabStorage,draft.services);
    if(recovery.saveDraft(draft)){draftNote.hidden=false;clearDraft.hidden=false;}
  }
  const editableControls=()=>[...form.querySelectorAll('input,textarea,select,button,summary')].map(element=>({element,disabled:element.disabled,tabIndex:element.tabIndex}));
  function lockControls(editable){for(const {element} of editable){if('disabled' in element)element.disabled=true;else element.tabIndex=-1;}}
  if(recovered){
    const data=recovered.data;
    for(const name of contactFields){if(typeof data[name]==='string'&&form.elements.namedItem(name)){form.elements.namedItem(name).value=data[name];if(name==='city')form.elements.namedItem(name).dispatchEvent(new Event('change',{bubbles:true}));}}
    if(referralField&&referral&&source)showReferral();
    const community=form.querySelector(`input[name=communityRate][value="${data.communityRate==='Yes'?'Yes':'No'}"]`);community.checked=true;
    if(data.ownsProperty==='Yes'||data.ownsProperty==='No'){const owns=form.querySelector(`input[name=ownsProperty][value="${data.ownsProperty}"]`);if(owns)owns.checked=true;}
    selected.clear();
    for(const item of data.services){if(item&&Object.hasOwn(tasks,item.service)&&tasks[item.service].includes(item.task)&&selected.size<15){selected.set(key(item.service,item.task),{service:item.service,task:item.task});categoryGroups.get(item.service).open=true;}}
    // A deep-linked service is additive to an unfinished draft, not a replacement.
    // A pending send is immutable until its original outcome has been reconciled.
    if(recovered.kind==='draft'){if(params.has('service'))choose(params.get('service') || '',params.get('task') || '');chooseLinkedJobs();}
    refresh();draftNote.hidden=false;
    if(recovered.kind==='pending'){
      pendingSubmission={data,editable:editableControls()};form.dataset.deliveryUnknown='true';lockControls(pendingSubmission.editable);
      const button=form.querySelector('button[type=submit]');button.disabled=false;button.firstChild.textContent='Try sending again ';
      message.textContent='Your previous send still needs confirmation. Press “Try sending again” to check the same request. Your original details are kept.';
      draftNote.textContent='Your original request is kept in this tab while we check whether it was saved.';
    }else{
      clearDraft.hidden=false;message.textContent='Your unfinished request was restored. Please choose a preferred time again if you want one.';
    }
  }
  form.addEventListener('input',saveDraft);form.addEventListener('change',saveDraft);
  clearDraft.addEventListener('click',()=>{
    if(pendingSubmission||sending)return;
    recovery.clear();clearServiceSelection(tabStorage);form.reset();selected.clear();refresh();form.dispatchEvent(new CustomEvent('appointment-conflict'));
    draftNote.hidden=true;clearDraft.hidden=true;message.textContent='Saved details cleared. You can start a new request.';form.querySelector('#service-heading').focus();
  });

  const journey=bookingJourney({form,describeOnly:()=>{if(selected.size||description.value.trim().length<10)return false;choose('Something else','Describe below');return selected.size>0;},resumeSelected:selected.size>0,services:()=>[...selected.values()],requestData:()=>pendingSubmission?.data||Object.fromEntries(new FormData(form))});
  const heroCopy=(()=>{const hero=document.querySelector('.booking-hero');return hero?{heading:hero.querySelector('h1'),intro:hero.querySelector('p:not(.overline)'),headingText:hero.querySelector('h1').textContent,introText:hero.querySelector('p:not(.overline)').textContent}:null;})();
  if(selected.size&&!pendingSubmission){const hero=document.querySelector('.booking-hero');if(hero){hero.querySelector('h1').textContent='Continue your service request';hero.querySelector('p:not(.overline)').textContent=journey.currentStep()===2?'Your jobs are selected. Choose a preferred time or have us arrange one, then add your details.':'Your jobs are selected. Add a short note about the other work so we can review it with you.';}}
  addressCheck(form);
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(sending)return;
    if(form.dataset.appointmentHolding==='true'){message.textContent='Please wait a moment while we check your selected time.';message.focus();return;}
    if(!pendingSubmission&&!selected.size){message.textContent='Please choose at least one job, or choose Something else and tell us about it.';groups.querySelector('summary').focus();return;}
    if(!pendingSubmission&&!form.reportValidity()) return;
    const button=form.querySelector('button[type=submit]');
    let data=pendingSubmission?.data;
    if(!data){
      data=Object.fromEntries(new FormData(form));
      data.services=[...selected.values()];
      data.appointmentSelection={mode:data.visitMode||'once',start:form.dataset.appointmentStart||null};
      data.appointmentHold=data.appointmentSelection.start?{token:form.dataset.appointmentHoldToken||'',clientKey:form.dataset.appointmentClientKey||''}:null;
      delete data.visitMode;
      const fingerprint=JSON.stringify(data);
      if(fingerprint!==requestFingerprint){requestKey=newRequestKey();requestFingerprint=fingerprint;}
      data.requestKey=requestKey;
    }
    sending=true;
    form.dataset.deliveryUnknown='true';
    const editable=pendingSubmission?.editable||editableControls();
    pendingSubmission={data,editable};
    const saved=recovery.savePending(data);
    lockControls(editable);clearDraft.hidden=true;
    if(saved){draftNote.hidden=false;draftNote.textContent='Your original request is kept in this tab while we check whether it was saved.';}
    form.setAttribute('aria-busy','true');
    button.disabled=true;
    button.firstChild.textContent='Sending… ';
    message.textContent='';
    form.querySelector('#email-fallback').hidden=true;
    let refreshCalendar=false;
    try{
      await deliverRequest(data);
      recovery.clear();clearServiceSelection(tabStorage);
      form.dataset.deliveryUnknown='false';
      form.hidden=true;
      // The page heading must stop describing an unfinished request once it has been sent.
      if(heroCopy){heroCopy.heading.textContent=heroCopy.headingText;heroCopy.intro.textContent=heroCopy.introText;}
      const success=document.querySelector('#form-success');
      success.hidden=false;
      success.querySelector('h3').setAttribute('tabindex','-1');
      success.querySelector('h3').focus();
    }catch(error){
      if(error.status>=400&&error.status<500)form.dataset.deliveryUnknown='false';
      if(error.status===409)refreshCalendar=true;
      message.textContent=requestErrorMessage(error);
      if(form.dataset.deliveryUnknown==='true')message.textContent+=' Your details are kept for this retry. Press “Try sending again” to check the same request, or contact us using the options below.';
      const fallback=form.querySelector('#email-fallback');
      const subject='Your Neighborhood Service Guy New Request';
      const jobs=data.services.map(x=>`${x.service}: ${x.task}`).join('\n');
      const body=[`Name: ${data.name}`,`Phone: ${data.phone}`,`Email: ${data.email}`,`Address: ${data.street}, ${data.city}, IL ${data.postalCode||''}`,`Preferred time: ${data.preferredTime || 'Not specified'}`,...(data.ownsProperty?[`Owns the property: ${data.ownsProperty}`]:[]),`Community Rate inquiry: ${data.communityRate}`,`Jobs requested:\n${jobs}`,`Details: ${data.description || 'Not specified'}`].join('\n\n');
      fallback.querySelector('a').href=`mailto:info@yourneighborhoodserviceguy.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.slice(0,2500))}`;
      fallback.hidden=false;
      message.focus();
    }finally{
      const unknown=form.dataset.deliveryUnknown==='true';
      if(!unknown){
        for(const {element,disabled,tabIndex} of editable){if('disabled' in element)element.disabled=disabled;else element.tabIndex=tabIndex;}
        pendingSubmission=null;
        if(!form.hidden){draftNote.textContent='Your unfinished details are kept in this tab for up to 24 hours.';saveDraft();}
      }
      sending=false;form.setAttribute('aria-busy','false');button.disabled=false;button.firstChild.textContent=unknown?'Try sending again ':'Send my request ';
      if(refreshCalendar)form.dispatchEvent(new CustomEvent('appointment-conflict'));
      journey?.refresh();
      form.dispatchEvent(new CustomEvent('request-delivery-state-changed'));
    }
  });
}
const motion=matchMedia('(prefers-reduced-motion: reduce)');
if(!motion.matches && document.querySelector('.hero')){
  let queued=false;
  const update=()=>{
    const y=Math.min(window.scrollY,700);
    document.documentElement.style.setProperty('--scroll-shift',`${y*.15}px`);
    document.documentElement.style.setProperty('--art-shift',`${y*.065}px`);
    queued=false;
  };
  window.addEventListener('scroll',()=>{if(!queued){queued=true;requestAnimationFrame(update)}},{passive:true});
  motion.addEventListener('change',()=>{if(motion.matches){document.documentElement.style.removeProperty('--scroll-shift');document.documentElement.style.removeProperty('--art-shift');}});
}

document.querySelectorAll(".service-category").forEach(category=>{const action=category.querySelector(".home-category-action");if(!action)return;const update=()=>{action.textContent=category.open?"Hide jobs":"View jobs";};category.addEventListener("toggle",update);update();});

