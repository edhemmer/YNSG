// Keep the existing form and delivery contracts while presenting one stage at a time.
// describeOnly: when nothing is ticked but the note describes the work, file it as "Something else".
export function bookingJourney({form,services,requestData,resumeSelected=false,describeOnly=()=>false}){
 const progress=form.querySelector('.booking-progress'),stages=[...form.querySelectorAll('[data-stage]')];
 if(!progress||stages.length!==3)return {refresh(){}};
 let step=1,arrange=false,hadTime=false,lastReview='',picking=false,dismissedStart='',confirmShown=false;
 const description=form.querySelector('#description'),workNote=description.closest('.form-field'),noteHome=form.ownerDocument.createComment('work-note'),detailsNote=form.querySelector('#booking-details-note');
 workNote.before(noteHome);
 let noteOnly=resumeSelected&&services().length>0&&description.required&&!description.validity.valid;
 const servicePicker=form.querySelector('#service-picker'),serviceHeading=form.querySelector('#service-heading'),serviceIntro=serviceHeading.nextElementSibling,originalHeading=serviceHeading.textContent,originalIntro=serviceIntro.textContent;
 const noteEdit=form.ownerDocument.createElement('button');noteEdit.type='button';noteEdit.className='booking-text-button';noteEdit.textContent='Edit jobs';noteEdit.hidden=true;noteHome.before(noteEdit);
 noteEdit.addEventListener('click',()=>{if(!locked()){noteOnly=false;show(1);refresh();}});
 function serviceView(){if(!services().length)noteOnly=false;servicePicker.hidden=Boolean(noteOnly);for(const extra of form.querySelectorAll('#quick-jobs,.browse-all-note'))extra.hidden=Boolean(noteOnly);noteEdit.hidden=!noteOnly;noteEdit.disabled=locked();serviceHeading.textContent=noteOnly?'A note about your other job':originalHeading;serviceIntro.textContent=noteOnly?'Your jobs are selected. Tell us a little about the other work before choosing a time.':originalIntro;}
 function placeNote(){if(!detailsNote)return;const target=step===1?noteHome.parentNode:detailsNote;if(workNote.parentNode===target)return;if(step===1)noteHome.after(workNote);else detailsNote.append(workNote);}
 const friendlyTime=text=>{const m=/(\d{4})-(\d{2})-(\d{2}) at (\d{2}):(\d{2})/.exec(text);if(!m)return text;const when=new Date(Date.UTC(+m[1],+m[2]-1,+m[3],12));if(Number.isNaN(when.getTime()))return text;const day=when.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',timeZone:'UTC'}),hour=+m[4],clock=((hour+11)%12+1)+':'+m[5]+' '+(hour<12?'AM':'PM');return day+' at '+clock+'.';};
 const locked=()=>form.dataset.deliveryUnknown==='true'||form.getAttribute('aria-busy')==='true'||form.dataset.appointmentHolding==='true';
 const farmDay=()=>services().some(job=>job.service==='Farm hand services');
 const message=form.querySelector('#form-message'),nextTime=form.querySelector('#booking-time-next'),summary=form.querySelector('#booking-summary');
 const timeChoice=form.querySelector('#time-choice'),pickButton=form.querySelector('#time-choice-pick'),chooser=form.querySelector('#appointment-chooser'),confirmBox=form.querySelector('#time-confirm'),confirmText=form.querySelector('#time-confirm-text'),changeTime=form.querySelector('#time-change');
 function refresh(){
  progress.querySelectorAll('[data-booking-step]').forEach(b=>{b.disabled=locked()||Number(b.dataset.bookingStep)>step||(farmDay()&&Number(b.dataset.bookingStep)===2);});
  const selected=Boolean(form.dataset.appointmentStart&&form.dataset.appointmentHoldToken)&&!farmDay();
  if(selected)arrange=false;
  nextTime.disabled=locked()||(!selected&&!arrange);
  // Step 2 has two clear paths: let us schedule it, or pick a time and confirm it.
  const hint=form.querySelector('#booking-next-hint');
  if(chooser){
   if(!selected)dismissedStart='';
   const showChooser=picking||selected,start=form.dataset.appointmentStart||'',confirming=selected&&dismissedStart!==start;
   chooser.hidden=!showChooser;pickButton.setAttribute('aria-expanded',String(showChooser));pickButton.disabled=locked();
   confirmBox.hidden=!confirming;timeChoice.hidden=confirming;
   if(confirming){confirmText.textContent=friendlyTime(form.querySelector('#preferredTime').value||'').replace(/\.$/,'');if(!confirmShown&&step===2){confirmShown=true;nextTime.focus({preventScroll:true});nextTime.scrollIntoView?.({block:'center'});}}else confirmShown=false;
   if(hint)hint.textContent=step===2&&showChooser&&!confirming&&!selected&&!locked()?'Tap a day, then tap a time. You will be asked to confirm it.':'';
  }
  serviceView();placeNote();
  const data=requestData(),jobs=services(),doc=form.ownerDocument;
  const fingerprint=JSON.stringify([step,jobs,data.preferredTime||'',selected,arrange,locked()]);
  if(fingerprint!==lastReview){lastReview=fingerprint;
  const heading=doc.createElement('strong');heading.textContent=(step===2?'Your selected jobs · ':'Your request · ')+jobs.length+' '+(jobs.length===1?'job':'jobs');
  const list=doc.createElement('ul');for(const job of jobs){const item=doc.createElement('li');const note=description.value.trim();item.textContent=job.service==='Something else'?(note?'Your note: '+(note.length>90?note.slice(0,90)+'…':note):'Another job (described in your note)'):job.service+': '+(job.task||'Details to review');list.append(item);}
  const time=doc.createElement('p');time.textContent=farmDay()?'Farm hand help · four-hour minimum. We’ll contact you to arrange the work, price, date and hours.':step===2&&!selected&&!arrange?'Choose how you’d like to set your time.':data.preferredTime?'Your time: '+friendlyTime(data.preferredTime)+' We’ll confirm it with you.':'We’ll arrange a time with you';
  const note=doc.createElement('p');note.className='tiny';note.textContent=step===2?'Nothing is sent until you press Send appointment request.':'One combined request. We’ll confirm the work, price and appointment with you.';
  const edit=doc.createElement('button');edit.type='button';edit.className='booking-text-button booking-edit-jobs';edit.textContent='Edit jobs';edit.disabled=locked();edit.addEventListener('click',()=>{if(!locked()){noteOnly=false;show(1);refresh();}});
  summary.replaceChildren(heading,list,edit,time,note);}
  if(hadTime&&!selected&&!arrange&&step===3&&!locked()&&!farmDay()){show(2);message.textContent='Please choose a time again, or ask us to arrange one.';}
  hadTime=selected;
 }
 function show(value,focus=true){
  step=value;if(step===2&&!(form.dataset.appointmentStart&&form.dataset.appointmentHoldToken))picking=false;serviceView();placeNote();stages.forEach(s=>s.hidden=Number(s.dataset.stage)!==step);
  progress.querySelectorAll('[data-booking-step]').forEach(b=>{b.disabled=locked()||Number(b.dataset.bookingStep)>step;b.setAttribute('aria-current',Number(b.dataset.bookingStep)===step?'step':'false');});
  summary.hidden=step===1;
  if(step>1)stages[step-1].querySelector('h2').after(summary);
  progress.querySelectorAll('[data-booking-step]').forEach(b=>{const completed=Number(b.dataset.bookingStep)<step;b.classList.toggle('booking-step-complete',completed);b.querySelector('span').textContent=completed?'✓':b.dataset.bookingStep;});
  if(focus){const heading=stages[step-1].querySelector('h2');heading.focus({preventScroll:true});heading.scrollIntoView?.({block:'start',behavior:'instant'});}
 }
 function advance(){
  if(locked())return;
  if(step===1){if(!services().length&&!describeOnly()){message.textContent='Choose at least one job to continue, or describe what you need in the note.';form.querySelector('#service-count').focus();return;}
   const description=form.querySelector('#description');if(!description.checkValidity()){description.reportValidity();return;}
   if(farmDay()){arrange=true;hadTime=false;message.textContent='';show(3);refresh();return;}
  }else if(step===2&&!form.dataset.appointmentStart&&!arrange){message.textContent='Choose an open time, or ask us to arrange one.';return;}
  message.textContent='';show(Math.min(3,step+1));refresh();
 }
 progress.hidden=false;form.dataset.guidedBooking='true';form.noValidate=true;form.querySelectorAll('[data-stage-controls]').forEach(s=>s.hidden=false);
 form.querySelector('#booking-services-next').addEventListener('click',advance);
 form.querySelector('#booking-skip-time').addEventListener('click',()=>{
  if(locked())return;
  if(!services().length&&!describeOnly()){message.textContent='Choose at least one job to continue, or describe what you need in the note.';form.querySelector('#service-count').focus();return;}
  const description=form.querySelector('#description');if(!description.checkValidity()){description.reportValidity();return;}
  // No slot is reserved; the owner will contact the customer to arrange a visit.
  if(form.dataset.appointmentStart){message.textContent='You already selected a time. Go to the time step to change it.';show(2);return;}
  arrange=true;hadTime=false;message.textContent='';show(3);refresh();
 });
 nextTime.addEventListener('click',advance);
 progress.querySelectorAll('[data-booking-step]').forEach(b=>b.addEventListener('click',()=>{if(!locked()&&Number(b.dataset.bookingStep)<=step){message.textContent='';if(Number(b.dataset.bookingStep)===1)noteOnly=false;show(farmDay()&&Number(b.dataset.bookingStep)===2?1:Number(b.dataset.bookingStep));refresh();}}));
 form.querySelectorAll('[data-booking-back]').forEach(b=>b.addEventListener('click',()=>{if(!locked()){message.textContent='';if(Number(b.dataset.bookingBack)===1||farmDay())noteOnly=false;show(farmDay()?1:Number(b.dataset.bookingBack));refresh();}}));
 form.querySelector('#calendar-clear').addEventListener('click',()=>{if(locked())return;arrange=true;hadTime=false;picking=false;show(3);});
 if(pickButton)pickButton.addEventListener('click',()=>{if(locked())return;picking=true;refresh();chooser.scrollIntoView?.({block:'start',behavior:'smooth'});});
 if(changeTime)changeTime.addEventListener('click',()=>{if(locked())return;dismissedStart=form.dataset.appointmentStart||'';picking=true;refresh();chooser.scrollIntoView?.({block:'start',behavior:'smooth'});});
 form.addEventListener('request-services-changed',refresh);
 form.addEventListener('appointment-selection-changed',refresh);form.addEventListener('input',refresh);form.addEventListener('change',refresh);
 form.addEventListener('submit',event=>{if(step<3&&!locked()){event.preventDefault();event.stopImmediatePropagation();advance();}},true);
 form.addEventListener('invalid',event=>{const stage=event.target.closest('[data-stage]');if(stage&&!locked()){show(Number(stage.dataset.stage),false);event.target.focus({preventScroll:true});event.target.scrollIntoView?.({block:'nearest'});}},true);
 form.addEventListener('appointment-conflict',()=>{arrange=false;if(!locked())show(services().length?2:1);refresh();});
 if(form.dataset.deliveryUnknown==='true')show(3,false);else show(resumeSelected&&services().length&&description.validity.valid&&!farmDay()?2:1,false);
 refresh();return {refresh,currentStep:()=>step};
}
