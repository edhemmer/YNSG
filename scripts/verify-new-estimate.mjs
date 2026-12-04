// New estimate sheet on a phone: add a service, retype its price, and the total follows. Synthetic data only.
import assert from 'node:assert/strict';
import http from 'node:http';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {readWorkspaceStyles} from './workspace-styles.mjs';
const require=createRequire(import.meta.url),{build}=require(require.resolve('esbuild',{paths:[require.resolve('tsx')]}));
const pw=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const bundle=await build({entryPoints:['tests/fixtures/new-estimate-harness.tsx'],bundle:true,write:false,nodePaths:[resolve('apps/web/node_modules')],platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}});
const css=readWorkspaceStyles();
const server=http.createServer((req,res)=>{
 if(req.url==='/bundle.js'){res.setHeader('Content-Type','text/javascript');return res.end(bundle.outputFiles[0].text);}
 if(req.url==='/style.css'){res.setHeader('Content-Type','text/css');return res.end(css);}
 if(req.url.startsWith('/api/')){res.setHeader('Content-Type','application/json');return res.end('{"services":[],"clients":[]}');}
 res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>');
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port+'/';
const executablePath=process.env.YNSG_CHROMIUM_EXECUTABLE;
const browser=await pw.chromium.launch(executablePath?{executablePath}:{});let checks=0;
try{
 for(const theme of ['light','dark']){
  const ctx=await browser.newContext({...pw.devices['iPhone 13'],colorScheme:theme});const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>new URL(route.request().url()).origin+'/'===origin?route.continue():route.abort());
  await page.goto(origin);await page.getByRole('button',{name:'+ Add service'}).tap();
  await page.locator('.ne-item').first().tap();
  const price=page.getByLabel('Price').first();
  assert.match(await price.inputValue(),/^\d+\.\d{2}$/);checks++;
  const size=await price.evaluate(e=>parseFloat(getComputedStyle(e).fontSize));assert.ok(size>=16,'price font under 16px makes iPhone zoom: '+size);checks++;
  const box=await price.boundingBox();const hit=await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('.ne-line-price input')!==null,{x:box.x+box.width/2,y:box.y+box.height/2});assert.ok(hit,'price box is covered');checks++;
  const before=await price.inputValue();
  await price.tap();assert.equal(await price.inputValue(),'');assert.equal(await price.getAttribute('placeholder'),before);checks++;
  await price.blur();assert.equal(await price.inputValue(),before,'leaving it empty keeps the old price');checks++;
  await price.tap();await page.keyboard.type('125');assert.equal(await price.inputValue(),'125');checks++;
  await price.blur();assert.equal(await price.inputValue(),'125.00');checks++;
  assert.ok(await page.getByRole('button',{name:/Send estimate · \$125\.00/}).isVisible());checks++;
  const small=await page.evaluate(()=>[...document.querySelectorAll('.ne-backdrop input:not([type=checkbox]),.ne-backdrop textarea')].filter(e=>parseFloat(getComputedStyle(e).fontSize)<16).length);assert.equal(small,0);checks++;
  assert.deepEqual(errors,[]);checks++;await ctx.close();
 }
}finally{await browser.close();server.close();}
console.log(`New estimate phone checks passed: ${checks}`);
