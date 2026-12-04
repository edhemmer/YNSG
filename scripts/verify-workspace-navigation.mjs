import {readWorkspaceStyles} from './workspace-styles.mjs';
import assert from 'node:assert/strict';
import http from 'node:http';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {auditReadability} from './readability.mjs';
import {settings} from '../tests/fixtures/owner-settings-data.mjs';
import {ownerFixture,organization,requestId,scheduleContext,resource} from '../tests/fixtures/owner-mobile-data.mjs';
const require=createRequire(import.meta.url),{build}=require(require.resolve('esbuild',{paths:[require.resolve('tsx')]}));
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const bundle=await build({entryPoints:['tests/fixtures/workspace-browser-harness.tsx'],bundle:true,write:false,nodePaths:[resolve('apps/web/node_modules')],platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"','process.env':'{}'}});
const css=readWorkspaceStyles();
const server=http.createServer((req,res)=>{if(req.url==='/bundle.js'){res.setHeader('Content-Type','text/javascript');res.end(bundle.outputFiles[0].text);}else if(req.url==='/style.css'){res.setHeader('Content-Type','text/css');res.end(css);}else{res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>');}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const output=resolve(process.env.YNSG_WORKSPACE_OUTPUT||'/tmp/ynsg-workspace-navigation');mkdirSync(output,{recursive:true});
const company2='20000000-0000-4000-8000-000000000002',errors=[],results=[];let browser;
async function mount({role='owner',width=390,path='?section=Requests',theme='light',state='issued',google='healthy'}={}){
 const page=await browser.newPage({viewport:{width,height:844},reducedMotion:'reduce'}),fixture=ownerFixture(state),writes=[],reads=[],control={memberships:[{organization_id:organization,role},{organization_id:company2,role:'bookkeeper'}],sessionStatus:200,workspace:null,post:null,messageError:false,messageMismatch:false,google};
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(theme=>document.addEventListener('DOMContentLoaded',()=>document.documentElement.dataset.theme=theme),theme);
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());if(url.origin!==origin)throw Error('External request blocked');
  if(!url.pathname.startsWith('/api/'))return route.continue();
  if(req.method()==='POST'&&url.pathname==='/api/privacy'&&req.postDataJSON().action==='read')return route.fulfill({status:503,json:{error:'Synthetic privacy read unavailable'}});
  if(url.pathname==='/api/google'&&req.method()==='POST'&&req.postDataJSON()?.action==='calendars')return route.fulfill({json:{calendars:[{id:'synthetic-calendar',summary:'Synthetic calendar',timeZone:'America/Chicago'}]}});
  if(req.method()==='POST'){writes.push({path:url.pathname,body:req.postData()});if(control.post)return control.post(route,req,url);return route.fulfill({status:503,json:{error:'Synthetic write unavailable'}});}
  reads.push(url.pathname+url.search);
  if(url.pathname==='/api/session')return route.fulfill({status:control.sessionStatus,json:control.sessionStatus===200?{email:'owner@example.invalid',memberships:control.memberships}:{error:'Sign in required'}});
  if(url.pathname==='/api/workspace'){
   if(control.workspace)return control.workspace(route,url);
   const org=url.searchParams.get('organization');
   return route.fulfill({json:{...fixture.data,brand:null,company:{id:org,display_name:'Synthetic Field Company',timezone:'America/Chicago',status:'active'},customers:[],outbox:[],invoiceAdmin:{},appointments:fixture.data.requests[0].appointments,schedulingPreferences:[],pagination:{page:Number(url.searchParams.get('page')),hasMore:false,appointmentFrom:new Date().toISOString()},features:{productionWorkflows:true}}});
  }
  if(url.pathname==='/api/job-clock'){const j=fixture.data.jobs.find(j=>j.id===url.searchParams.get('job'));return route.fulfill({json:{organization:url.searchParams.get('organization'),actor:'00000000-0000-4000-8000-000000000001',job:j.id,revision:j.revision,status:j.status,checkedAt:new Date().toISOString(),closedSeconds:1800,runningSince:j.status==='working'?new Date(Date.now()-60000).toISOString():null}});}
  if(url.pathname==='/api/owner-day')return route.fulfill({json:{checkedAt:new Date().toISOString(),timezone:'America/Chicago',hasMore:false,calls:fixture.data.requests[0].appointments.filter(a=>a.status==='reserved').map(a=>({id:a.id,requestId:requestId,startAt:a.start_at,arrivalAt:a.arrival_at||a.start_at,endAt:a.end_at,name:fixture.data.requests[0].original_submission.name,address:'100 Synthetic Street, DeKalb',phone:'5550100999',tasks:['Furniture assembly']}))}});
  if(url.pathname==='/api/owner-work')return route.fulfill({json:{checkedAt:new Date().toISOString(),page:0,total:fixture.data.jobs.length,hasMore:false,items:fixture.data.jobs.filter(j=>['working','paused','completed'].includes(j.status)&&!fixture.data.invoices.some(i=>i.job_id===j.id)).map(j=>({job:j.id,request:requestId,name:fixture.data.requests[0].original_submission.name,address:'100 Synthetic Street, DeKalb',tasks:['Furniture assembly'],status:j.status}))}});
  if(url.pathname==='/api/configuration')return route.fulfill({json:{ready:true,configuration:{version:1,settings},catalog:[]}});
  if(url.pathname==='/api/mail-transport')return route.fulfill({json:{enabled:true,sender:'notifications@example.invalid'}});
  if(url.pathname==='/api/scheduling-readiness')return route.fulfill({json:{websiteCalendarReady:true,mailServiceReady:true,mailReady:true,routesStatus:'active',checks:[],publicAvailabilityConfigured:true,recurringReservationsReady:true,background:{mailSwitchEnabled:true,schedulerStatus:{jobs:[{name:'ynsg-mail-worker',active:true}]},executionHealth:{checkedAt:new Date().toISOString(),workers:[{kind:'mail',lastRequestedAt:new Date().toISOString(),lastSuccessfulAt:new Date().toISOString(),lastOutcome:'success'}],queue:{needsReview:0,overdue:0,waiting:0}}}}});
  if(url.pathname==='/api/scheduling-review')return route.fulfill({json:{...scheduleContext,...(url.searchParams.has('appointment')?{appointment:fixture.data.requests[0].appointments[0],appointmentResources:[resource]}:{})}});
  if(url.pathname==='/api/availability')return route.fulfill({json:{reserved:false,timezone:'America/Chicago',validUntil:new Date(Date.now()+60000).toISOString(),times:[{start:(url.searchParams.get('day')||'2099-10-19')+'T14:00:00Z'}]}});
  if(url.pathname==='/api/google')return route.fulfill({json:{missing:[],calendarSyncEnabled:control.google==='healthy',dispatcherEnabled:control.google==='healthy',delivery:{enabled:control.google==='healthy'},maps:null,connection:{connected:control.google!=='disconnected',health:control.google,email:null,services:{calendar:control.google==='healthy',gmail:control.google==='healthy'},calendarId:'synthetic-calendar',canCreateCalendar:false,checkedAt:null,gmailTest:'not_tested'}}});
  if(url.pathname==='/api/notification-attention'){
   if(control.messageError)return route.fulfill({status:503,json:{error:'Synthetic message read unavailable'}});
   const view=url.searchParams.get('view'),org=url.searchParams.get('organization');
   return route.fulfill({json:{organization:control.messageMismatch?company2:org,view,page:Number(url.searchParams.get('page')),total:view==='recent'?2:0,hasMore:false,enabled:true,checkedAt:'2026-11-01T12:00:00Z',records:view==='recent'?['2026-11-01T06:30:00Z','2026-11-01T07:30:00Z'].map((created_at,i)=>({id:'20000000-0000-4000-8000-00000000000'+(i+3),kind:'appointment.confirmation',status:'accepted',object_id:requestId,request_id:requestId,created_at,next_attempt_at:created_at,lease_until:null,attempts:1})):[]}});
  }
  if(url.pathname==='/api/request-inbox')return route.fulfill({json:fixture.data});
  return route.fulfill({status:503,json:{error:'Synthetic optional data unavailable'}});
 });
 page.setDefaultTimeout(12000);await page.goto(origin+'/owner'+path);await page.locator('#main h1').waitFor();
 return {page,reads,writes,control};
}
async function heading(page,name){await page.locator('#main h1').filter({hasText:name==='Job'?'Morgan Synthetic Neighbor':name}).waitFor();}
async function go(page,label){
 const dock=page.locator('.crm-mobile-dock');
 if(await dock.isVisible()&&['Today','Requests','Schedule','Jobs'].includes(label))await dock.getByRole('button',{name:label,exact:true}).click();
 else{if(await dock.isVisible())await dock.getByRole('button',{name:'More workspace tools'}).click();const nav=page.getByRole('navigation',{name:'Workspace',exact:true}),target=nav.getByRole('button',{name:label,exact:true});if(!await target.isVisible())await nav.locator('.sidebar-more>summary').click();await target.click();}
}
async function layout(page,label){
 const failures=await page.evaluate(()=>{
  const fail=[];if(document.documentElement.scrollWidth>innerWidth+1)fail.push('horizontal overflow');
  for(const el of document.querySelectorAll('.money-invoice>summary')){if(!el.getClientRects().length)continue;const r=el.getBoundingClientRect();if(r.height<44||r.left<0||r.right>innerWidth+1)fail.push('invoice summary clipped or too small');}
  for(const el of document.querySelectorAll('.money-invoice>summary>span:first-child'))if(el.getClientRects().length&&el.getBoundingClientRect().width<120)fail.push('invoice identity squeezed into a narrow column');
  for(const el of document.querySelectorAll('.timer-recovery button')){const r=el.getBoundingClientRect();if(r.height<44||r.left<0||r.right>innerWidth+1)fail.push('timer recovery control clipped or too small');}
  return fail;
 });assert.deepEqual(failures,[],label);results.push(label);
}
try{
 for(const engine of (process.argv.includes('--chromium-only')?['chromium']:['chromium','webkit'])){
  browser=await(engine==='webkit'?webkit:chromium).launch({headless:true,...(engine==='chromium'&&process.env.YNSG_CHROMIUM_EXECUTABLE?{executablePath:process.env.YNSG_CHROMIUM_EXECUTABLE}:{})});
  {
   const {page,writes,reads}=await mount();
   await heading(page,'Requests');await go(page,'Schedule');await heading(page,'Schedule');await go(page,'Jobs');await heading(page,'Jobs');
   await page.goBack();await heading(page,'Schedule');await page.goBack();await heading(page,'Requests');await page.goForward();await heading(page,'Schedule');await page.goForward();await heading(page,'Jobs');
   assert.equal(new URL(page.url()).searchParams.get('organization'),organization);
   await page.reload();await heading(page,'Jobs');await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await heading(page,'Jobs');
   assert.ok(reads.some(s=>s.startsWith('/api/session')));assert.equal(writes.length,0);await page.close();results.push(engine+' full-shell mobile Back/Forward/reload/session focus');
  }
  {
   const {page,control,writes}=await mount({path:'?section=Money&request='+requestId});await heading(page,'Billing');
   assert.equal(new URL(page.url()).searchParams.has('request'),false);
   await page.getByLabel('Switch business').selectOption(company2);await heading(page,'Billing');assert.equal(new URL(page.url()).searchParams.get('organization'),company2);
   await page.goBack();await heading(page,'Billing');assert.equal(new URL(page.url()).searchParams.get('organization'),organization);
   control.memberships=[{organization_id:organization,role:'technician'}];await page.evaluate(()=>window.dispatchEvent(new Event('focus')));await heading(page,'Jobs');assert.equal(await page.getByRole('navigation',{name:'Workspace',exact:true}).getByRole('button',{name:'Billing'}).count(),0);
   assert.equal(writes.length,0);await page.close();results.push(engine+' company history and live role revocation');
  }
  {
   const {page,writes,control}=await mount({role:'owner',state:'confirmed',path:'?section=Work&request='+requestId});
   await page.getByRole('button',{name:'Start work',exact:true}).evaluate(button=>{button.click();button.click();});
   await page.getByText('The timer result is unconfirmed.',{exact:false}).waitFor();assert.equal(writes.length,1);
   const first=writes[0].body,command=JSON.parse(first);
   await page.setViewportSize({width:320,height:844});await page.addStyleTag({content:'html{font-size:32px!important}'});await layout(page,engine+' timer recovery 320px 200% text');
   await page.reload();await page.getByRole('button',{name:'Check saved timer action',exact:true}).waitFor();assert.equal(writes.length,1);
   await page.getByRole('button',{name:'Start work',exact:true}).click();assert.equal(writes.length,1);
   control.post=route=>route.fulfill({json:{ok:true,result:{id:command.id,revision:command.revision+1,status:'working'}}});
   await page.getByRole('button',{name:'Check saved timer action',exact:true}).click();await page.getByText('Job and time record saved.',{exact:true}).waitFor();assert.equal(writes.length,2);assert.equal(writes[1].body,first);
   assert.equal(await page.evaluate(()=>sessionStorage.length),0);await page.close();results.push(engine+' durable exact timer retry after reload, duplicate click and blocked alternate action');
  }
  {
   const {page,writes}=await mount({state:'working',path:'?section=Requests'});await heading(page,'Requests');
   await page.getByRole('button',{name:'Open Morgan Synthetic Neighbor request',exact:true}).click();await heading(page,'Job');
   assert.equal(await page.locator('.crm-mobile-dock').getByRole('button',{name:'Requests',exact:true}).getAttribute('aria-current'),'page');
   await page.getByRole('button',{name:'Back to Requests',exact:true}).click();await heading(page,'Requests');
   await go(page,'Jobs');await heading(page,'Jobs');await page.getByRole('button',{name:'Open job',exact:true}).click();await heading(page,'Job');
   await page.getByRole('button',{name:'All jobs',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Back to Requests',exact:true}).count(),0);
   await page.reload();await heading(page,'Job');await page.getByRole('button',{name:'All jobs',exact:true}).click();await heading(page,'Jobs');
   assert.equal(writes.length,0);await page.close();results.push(engine+' contextual return and direct/job-list fallback do not reuse stale origin');
  }
  {
   const {page,control,writes}=await mount({state:'confirmed',path:'?section=Work&request='+requestId});await heading(page,'Job');
   const start=await page.getByRole('button',{name:'Start work',exact:true}).elementHandle();let release,started;
   const gate=new Promise(resolve=>{release=resolve}),entered=new Promise(resolve=>{started=resolve});
   control.workspace=async route=>{started();await gate;return route.fulfill({status:503,json:{error:'Synthetic refresh outage'}})};
   await page.getByRole('button',{name:'Refresh',exact:true}).click();await entered;await heading(page,'Job');assert.equal(await start.evaluate(el=>el.isConnected),true);
   assert.equal(await page.getByText('Open your workspace',{exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'Reload workspace',exact:true}).count(),0);
   release();await page.getByRole('alert').filter({hasText:'Saved records could not be refreshed'}).waitFor();assert.equal(await start.evaluate(el=>el.isConnected),true);
   assert.equal(writes.length,0);await page.close();results.push(engine+' same-company pending and failed refresh preserve the mounted job without a reload gate');
  }
  for(const role of ['dispatcher','bookkeeper','technician']){
   const {page,writes}=await mount({role,path:'?section=Settings&request='+requestId+'&customer='+requestId});
   await heading(page,role==='dispatcher'?'Requests':role==='bookkeeper'?'Billing':'Jobs');assert.equal(new URL(page.url()).searchParams.has('request'),false);assert.equal(new URL(page.url()).searchParams.has('customer'),false);assert.equal(writes.length,0);await page.close();
  }results.push(engine+' denied deep links sanitized for all staff roles');
  {
   const {page,reads,writes}=await mount({path:'?section=Money'});
   const expense=page.locator('#billing-panel-expenses'),expenseTab=page.getByRole('tab',{name:'Expenses',exact:true}),invoicesTab=page.getByRole('tab',{name:'Invoices',exact:true});
   const mileage=page.locator('#billing-panel-mileage');
   assert.equal(reads.filter(path=>/^\/api\/(finance-activity|mileage)\?/.test(path)).length,0);
   assert.equal(await expense.locator('input').count(),0);assert.equal(await mileage.locator('input').count(),0);
   await expenseTab.click();await expense.getByText('Record a paid business expense',{exact:true}).click();await expense.getByLabel('Vendor',{exact:true}).fill('Synthetic retained draft');
   const expenseReads=reads.filter(path=>path.startsWith('/api/finance-activity?')).length;assert.equal(expenseReads,1);
   await invoicesTab.click();
   page.once('dialog',dialog=>dialog.dismiss());await go(page,'Requests');await heading(page,'Billing');
   await expenseTab.click();assert.equal(await expense.getByLabel('Vendor',{exact:true}).inputValue(),'Synthetic retained draft');
   assert.equal(reads.filter(path=>path.startsWith('/api/finance-activity?')).length,expenseReads);
   assert.equal(reads.filter(path=>path.startsWith('/api/mileage?')).length,0);
   page.once('dialog',dialog=>dialog.accept());await page.getByLabel('Switch business').selectOption(company2);await heading(page,'Billing');
   assert.equal(await page.locator('#billing-panel-expenses input,#billing-panel-mileage input').count(),0);
   assert.equal(writes.length,0);await page.close();results.push(engine+' tools defer reads, retain collapsed drafts and guard company/navigation changes');
  }
  for(const width of [320,375,390,430,768,1366])for(const theme of ['light','dark']){
   const {page,writes}=await mount({width,theme,path:'?section=Money'});await heading(page,'Billing');
   assert.equal(await page.locator('.money-invoice:not([open])').count(),1);assert.equal(await page.getByRole('tab',{selected:true}).count(),1);
   await layout(page,engine+' money '+width+' '+theme);
   if(width===390&&theme==='light')await page.screenshot({path:output+'/'+engine+'-money-closed.png',fullPage:true});
   await page.locator('.money-invoice>summary').click();await page.getByRole('link',{name:'View / print invoice'}).waitFor();await layout(page,engine+' expanded invoice '+width+' '+theme);
   if(width===390&&theme==='light')await page.screenshot({path:output+'/'+engine+'-money-normal.png',fullPage:true});
   await page.addStyleTag({content:'html{font-size:32px!important}'});await layout(page,engine+' 200% money '+width+' '+theme);
   assert.equal(writes.length,0);if(width===390&&theme==='light')await page.screenshot({path:output+'/'+engine+'-money.png',fullPage:true});await page.close();
  }
  for(const width of [320,375,390,430,768,1366])for(const theme of ['light','dark']){
   const {page,reads,writes}=await mount({width,theme,state:'working',path:'?section=Dashboard'});await heading(page,'Today');await page.getByRole('button',{name:'Continue job',exact:true}).waitFor();
   assert.equal(await page.locator('.marketing-assistant,.metric-grid,.business-brief').count(),0);assert.equal(reads.filter(p=>p.startsWith('/api/business-snapshot')).length,0);assert.equal(await page.locator('.field-desk h2').filter({hasText:'Morgan Synthetic Neighbor'}).count(),1);
   await layout(page,engine+' field desk '+width+' '+theme);if(width===390&&theme==='light')await page.screenshot({path:output+'/'+engine+'-field-desk.png',fullPage:true});
   assert.equal(await page.getByLabel('Search customers, jobs and requests').isVisible(),true);await page.getByLabel('Search customers, jobs and requests').fill('morgan assembly');
   await page.getByRole('status').filter({hasText:'2 matches in the loaded queue'}).waitFor();
   assert.equal(await page.locator('[aria-label="Matching work"] .field-queue-row').count(),2);
   await page.addStyleTag({content:'html{font-size:32px!important}'});await layout(page,engine+' finder 200% '+width+' '+theme);
   await page.getByLabel('Search customers, jobs and requests').fill('no matching customer');await page.getByRole('status').filter({hasText:'0 matches'}).waitFor();
   await page.getByRole('button',{name:'Clear',exact:true}).click();await page.getByRole('button',{name:'Continue job',exact:true}).waitFor();
   await page.addStyleTag({content:'html{font-size:16px!important}'});
   await page.getByLabel('Search customers, jobs and requests').fill('morgan assembly');
   await page.locator('[aria-label="Matching work"] .field-queue-row').filter({hasText:'Working job'}).click();await heading(page,'Job');await page.getByRole('button',{name:'Back to Today',exact:true}).waitFor();assert.equal(await page.getByRole('tab',{name:'Work',exact:true}).getAttribute('aria-selected'),'true');if(width===390){const action=page.getByRole('button',{name:'Finish work',exact:true});await action.waitFor();const actionBounds=await action.boundingBox(),dockBounds=await page.locator('.crm-mobile-dock').boundingBox();assert.ok(actionBounds&&dockBounds&&actionBounds.y+actionBounds.height<=dockBounds.y,'Finish work must be visible above the phone dock without scrolling');}const brief=page.getByRole('tabpanel',{name:'Work',exact:true});assert.match(await brief.textContent(),/Assemble a small bookcase/);await layout(page,engine+' one field job '+width+' '+theme);await page.addStyleTag({content:'html{font-size:32px!important}'});await layout(page,engine+' agreed work 200% '+width+' '+theme);await page.addStyleTag({content:'html{font-size:16px!important}'});if(width===390&&theme==='light')await page.screenshot({path:output+'/'+engine+'-job-full.png',fullPage:true});if(width===390&&theme==='light')await page.locator('.field-job').screenshot({path:output+'/'+engine+'-field-job.png'});
   await go(page,'Marketing');await heading(page,'Marketing');await page.locator('.marketing-assistant').waitFor();assert.equal(await page.locator('.field-desk,.field-job').count(),0);assert.equal(writes.length,0);await page.close();
  }
  for(const width of [320,375,390,430,768,1366])for(const theme of ['light','dark']){
   const {page,writes}=await mount({width,theme,state:'new',path:'?section=Dashboard'});await heading(page,'Today');
   await page.getByLabel('Search customers, jobs and requests').fill('fictional dekalb reviewing');
   const match=page.locator('[aria-label="Matching work"] .field-queue-row');await match.waitFor();assert.match(await match.textContent(),/100 Fictional Lane.*DeKalb/);
   await page.addStyleTag({content:'html{font-size:32px!important}'});await layout(page,engine+' pending address finder '+width+' '+theme);
   if(width===390&&theme==='light')await page.screenshot({path:output+'/'+engine+'-request-finder.png',fullPage:true});
   await match.click();await heading(page,'Job');await page.getByRole('button',{name:'Create estimate',exact:true}).waitFor();await page.getByText('Agreed in person or hourly pricing',{exact:true}).click();await page.getByRole('button',{name:'Save agreed quote & prepare job',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:/Schedule appointment|Review appointment/}).count(),0);await page.getByRole('button',{name:'Back to Today',exact:true}).click();await heading(page,'Today');assert.equal(writes.length,0);await page.close();
  }
  for(const width of [320,390,1366])for(const theme of ['light','dark']){
   const {page,writes,control}=await mount({width,theme,path:'?section=Activity'});await heading(page,'Activity');const activity=page.getByRole('region',{name:'Notification attention'});
   await activity.getByText('No messages need attention on this page.',{exact:true}).waitFor();await activity.getByRole('button',{name:'Recent messages',exact:true}).click();
   await activity.getByText('Accepted by email service',{exact:true}).first().waitFor();assert.equal(await activity.locator('article').count(),2);assert.match(await activity.textContent(),/1:30 AM CDT/);assert.match(await activity.textContent(),/1:30 AM CST/);assert.equal(await activity.getByRole('button',{name:'Recent messages'}).getAttribute('aria-pressed'),'true');
   await layout(page,engine+' message history '+width+' '+theme);await page.addStyleTag({content:'html{font-size:32px!important}'});await layout(page,engine+' message history 200% '+width+' '+theme);await page.addStyleTag({content:'html{font-size:16px!important}'});
   if(width===390)await page.screenshot({path:output+'/'+engine+'-message-history-'+theme+'.png',fullPage:true});
   control.messageError=true;await activity.getByRole('button',{name:'Refresh messages'}).click();await activity.getByRole('alert').waitFor();assert.equal(await activity.locator('article').count(),0);
   control.messageError=false;control.messageMismatch=true;await activity.getByRole('button',{name:'Refresh messages'}).click();await activity.getByRole('status').waitFor({state:'hidden'});await activity.getByRole('alert').waitFor();assert.equal(await activity.locator('article').count(),0);
   control.messageMismatch=false;await activity.getByRole('button',{name:'Refresh messages'}).click();await activity.locator('article').first().waitFor();await activity.getByRole('button',{name:'Open service request',exact:true}).first().click();await heading(page,'Job');assert.equal(writes.length,0);await page.close();results.push(engine+' message history timezone, scoped validation, retry and job navigation '+width+' '+theme);
  }
  {
   const {page,writes,control}=await mount({path:'?section=Dashboard',google:'disconnected'});const notice=page.getByRole('complementary',{name:'Google connection notice'});await notice.getByRole('button',{name:'Reconnect Google',exact:true}).waitFor();await notice.getByRole('button',{name:'Open Google setup'}).click();await heading(page,'Settings');await page.locator('#google-setup').waitFor();assert.equal(await notice.count(),0);await page.locator('#google-setup').getByRole('button',{name:'Connect Google',exact:true}).waitFor();assert.deepEqual(writes,[]);control.google='healthy';await page.locator('.google-connection-options>summary').click();await page.locator('#google-setup').getByRole('button',{name:'Refresh status',exact:true}).click();await page.getByText('Google account connected',{exact:true}).waitFor();await go(page,'Today');await heading(page,'Today');await notice.waitFor({state:'hidden'});await page.close();results.push(engine+' persistent disconnected notice opens actual setup, reconnect control and healthy recovery without writes');
  }
  {
   const {page,writes}=await mount({path:'?section=Settings',google:'healthy'});await heading(page,'Settings');const google=page.locator('#google-setup');
   await google.getByText('Connected',{exact:true}).waitFor();assert.equal(await google.locator('.settings-google-action button').count(),0);assert.equal(await google.locator('.google-connection-options').getAttribute('open'),null);
   await google.locator('.google-connection-options>summary').click();await google.getByRole('button',{name:'Reconnect Google',exact:true}).waitFor();assert.equal(writes.length,0);await page.close();results.push(engine+' healthy Google requires no reconnect and retains an optional advanced action');
  }
  {
   const {page,writes}=await mount({path:'?section=Settings&setup=services'});await page.getByLabel('Business settings sections',{exact:true}).waitFor();const catalog=page.locator('#company-service-catalog');await catalog.waitFor();await page.waitForFunction(()=>{const r=document.getElementById('company-service-catalog')?.getBoundingClientRect();return r&&r.top>=0&&r.top<innerHeight});assert.equal(new URL(page.url()).searchParams.has('setup'),false);assert.equal(writes.length,0);await page.close();results.push(engine+' service setup intent survives route cleanup and opens the actual catalog');
  }
  for(const width of [320,390,1366])for(const theme of ['light','dark']){
   const {page,writes}=await mount({width,theme,path:'?section=Settings',google:'disconnected'});await heading(page,'Settings');
   const settingsPanel=page.getByRole('region',{name:'Business settings'});
   await settingsPanel.getByRole('button',{name:'Connect Google',exact:true}).waitFor();
   assert.equal(await settingsPanel.getByRole('navigation',{name:'Settings categories'}).count(),1);assert.equal(await settingsPanel.locator('.settings-section[open]').count(),0);
   assert.equal(await settingsPanel.getByRole('button',{name:'Connect Google',exact:true}).count(),1);
   assert.equal(await page.getByRole('complementary',{name:'Google connection notice'}).count(),0);
   assert.equal(await settingsPanel.locator('.settings-status li').count(),3);
   assert.equal(await settingsPanel.getByRole('textbox').count(),0);
   await layout(page,engine+' settings '+width+' '+theme);assert.deepEqual((await auditReadability(page)).failures,[],engine+' settings text readability '+width+' '+theme);
   if(width===390||width===1366)await page.screenshot({path:output+'/'+engine+'-settings-'+width+'-'+theme+'.png',fullPage:true});
   const categories=settingsPanel.getByRole('navigation',{name:'Settings categories'});await categories.getByRole('button',{name:'Business',exact:true}).click();
   const business=settingsPanel.locator('.company-settings');await business.getByLabel(/^Business name/).fill('Synthetic retained company draft');
   const sections=business.getByRole('navigation',{name:'Business settings sections'});await sections.getByRole('button',{name:'Schedule',exact:true}).click();assert.equal(await business.getByLabel(/^Business name/).isVisible(),false);await business.getByLabel('Time between appointments (minutes)',{exact:false}).fill('35');
   await sections.getByRole('button',{name:'Business',exact:true}).click();assert.equal(await business.getByLabel(/^Business name/).inputValue(),'Synthetic retained company draft');
   await categories.getByRole('button',{name:'Connections',exact:true}).click();page.once('dialog',dialog=>dialog.dismiss());await go(page,'Requests');await heading(page,'Settings');
   await categories.getByRole('button',{name:'Business',exact:true}).click();assert.equal(await business.getByLabel(/^Business name/).inputValue(),'Synthetic retained company draft');await sections.getByRole('button',{name:'Schedule',exact:true}).click();assert.equal(await business.getByLabel('Time between appointments (minutes)',{exact:false}).inputValue(),'35');
   await categories.getByRole('button',{name:'Connections',exact:true}).click();const email=settingsPanel.locator('#settings-delivery');await email.locator(':scope>summary').click();
   await email.getByText('Email delivery controls',{exact:true}).click();await email.getByRole('button',{name:'Send a test email',exact:true}).waitFor();await email.locator(':scope>summary').click();
   await page.addStyleTag({content:'html{font-size:32px!important}'});await layout(page,engine+' settings 200% '+width+' '+theme);
   assert.equal(writes.length,0);await page.close();results.push(engine+' settings concise status, single Google action, preserved draft and reachable delivery controls '+width+' '+theme);
  }
  {
   const {page,writes,control}=await mount({width:390,path:'?section=Settings&setup=services'});await page.getByLabel('Business settings sections',{exact:true}).waitFor();const business=page.locator('.company-settings');await business.getByRole('navigation',{name:'Business settings sections'}).getByRole('button',{name:'Business',exact:true}).click();await business.getByLabel(/^Business name/).fill('Synthetic one-action save');control.post=(route,req,url)=>{assert.equal(url.pathname,'/api/configuration');assert.equal(req.postDataJSON().expectedVersion,1);return route.fulfill({json:{ok:true,result:{version:2}}});};await business.getByRole('button',{name:'Save changes',exact:true}).click();await business.getByText('Settings version 2 published.',{exact:false}).waitFor();assert.equal(writes.length,1);assert.equal(JSON.parse(writes[0].body).settings.sellerLegalName,'Synthetic one-action save');assert.equal(await business.getByRole('button',{name:'Save changes',exact:true}).isDisabled(),true);await page.close();results.push(engine+' one-action settings publish retains canonical version and saved confirmation');
  }
  {
   const {page,writes}=await mount({path:'?section=Snapshot'});const planner=page.locator('.growth-planner');await planner.locator(':scope>summary').click();assert.match(await planner.getByRole('definition').allTextContents().then(x=>x.join(' ')),/70/);await planner.locator('.growth-scale>summary').click();await planner.getByText('Scenario costs and capacity, not a forecast',{exact:true}).waitFor();assert.match(await planner.textContent(),/11 \/ 22/);await planner.getByLabel('Average completed job revenue ($)',{exact:true}).fill('0');await planner.getByRole('status').waitFor();assert.equal(await planner.locator('.growth-scale .growth-results').count(),0);await planner.getByRole('button',{name:'Reset example assumptions'}).click();await planner.locator('.growth-scale .growth-results').waitFor();await page.setViewportSize({width:320,height:844});await page.addStyleTag({content:'html{font-size:32px!important}'});await layout(page,engine+' growth plan 320px 200% text');assert.equal(writes.length,0);await page.close();results.push(engine+' growth assumptions, invalid-input guard and paid crew capacity model');
  }
  await browser.close();browser=null;
 }
 assert.deepEqual(errors,[]);writeFileSync(output+'/results.json',JSON.stringify({cases:results.length,results,uncaughtErrors:errors,externalActions:0},null,2));console.log('PASS: '+results.length+' full workspace navigation and invoice checks; synthetic API only.');
}finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));}
