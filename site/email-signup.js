// Seasonal email sign-up. Sends to /api/email-signup.
for(const form of document.querySelectorAll('form[data-email-signup]')){
 const status=form.querySelector('[data-signup-status]'),button=form.querySelector('button[type=submit]');
 const problem='We could not add you right now. Please try again, or call or text 815-680-1775.';
 let sent=false;
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!form.reportValidity())return;
  const requestKey=globalThis.crypto?.randomUUID?.();
  if(!requestKey){status.textContent=problem;return;}
  button.disabled=true;status.textContent='Adding you…';
  try{
   const response=await fetch('/api/email-signup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...Object.fromEntries(new FormData(form).entries()),requestKey})});
   const result=await response.json().catch(()=>({}));
   if(!response.ok||result.ok!==true){status.textContent=result.error||problem;return;}
   sent=true;form.querySelectorAll('input,button').forEach(el=>{el.disabled=true;});
   status.textContent='Thanks, we have your email. You can unsubscribe any time.';
  }catch{status.textContent=problem;}
  finally{if(!sent)button.disabled=false;}
 });
}
