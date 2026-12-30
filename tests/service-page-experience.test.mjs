import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {servicePages,serviceMedia,servicePicker} from '../scripts/service-experience.mjs';
import {homeServicePicker} from '../site/home-service-picker.js';
import {saveServiceSelection,clearServiceSelection} from '../site/service-selection.js';
import {seo} from '../scripts/seo.mjs';
const manifest=JSON.parse(readFileSync(new URL('../site/assets/services/image-manifest.json',import.meta.url)));
test('every service uses its supplied image and descriptive image/search metadata',()=>{
 for(const slug of Object.keys(servicePages)){const m=serviceMedia(slug,manifest),graph=JSON.parse(seo(slug,'Service','A useful local service description',m).schema)['@graph'];assert.ok(m.src.endsWith('-960.webp'));assert.ok(readFileSync(new URL('../site/pages/home.html',import.meta.url),'utf8').includes('src="'+m.src+'"'),'Service page must reuse the actual homepage-panel image');assert.ok(graph.some(x=>x['@type']==='ImageObject'&&x.contentUrl.endsWith(m.src)));assert.ok(graph.find(x=>x['@type']==='Service').image);}
 const text=JSON.stringify(seo('leaf-cleanup-dekalb-il','Leaf','Seasonal leaf management in DeKalb.'));assert.doesNotMatch(text,/bagging|Leaf Cleanup|Leaf cleanup/);
});
test('service-page picker prioritizes relevant choices and restores a mixed request without assuming consent',()=>{
 const dom=new JSDOM(servicePicker('leaf-cleanup-dekalb-il'),{url:'https://example.invalid/leaf-cleanup-dekalb-il'}),doc=dom.window.document;saveServiceSelection(dom.window.sessionStorage,[{service:'Help around the home',task:'Furniture assembly'}]);homeServicePicker(doc);const first=doc.querySelector('fieldset details');assert.equal(first.open,true);assert.equal(JSON.parse(first.querySelector('input').value).task,'Leaf management');assert.equal(doc.querySelectorAll('input:checked').length,1);first.querySelector('input').click();assert.equal(doc.querySelectorAll('input:checked').length,2);clearServiceSelection(dom.window.sessionStorage);doc.defaultView.dispatchEvent(new dom.window.PageTransitionEvent('pageshow',{persisted:true}));assert.equal(doc.querySelectorAll('input:checked').length,0);dom.window.close();
});
test('every service page stands alone as a landing page with both calls to action, trust points and how it works',async()=>{
 const {landingPage}=await import('../scripts/service-experience.mjs');
 const contact={phoneDisplay:'815-680-1775',phoneE164:'+18156801775',hours:'Monday–Friday, 8 AM–5 PM, last job starts at 3 PM'};
 for(const slug of Object.keys(servicePages)){
  const html=landingPage(slug,readFileSync(new URL('../site/pages/'+slug+'.html',import.meta.url),'utf8'),contact);
  const doc=new JSDOM(html).window.document;
  assert.equal(doc.querySelectorAll('.service-hero-actions a[href="tel:+18156801775"]').length,1,slug);
  assert.equal(doc.querySelectorAll('.service-trust li').length,4,slug);
  assert.equal(doc.querySelectorAll('.service-steps li').length,3,slug);
  const band=doc.querySelector('.service-cta-band');assert.ok(band,slug);
  const request=new URL(band.querySelector('a[href^="/request/"]').href,'https://x.test');assert.equal(request.searchParams.get('service'),servicePages[slug].service,slug);
  assert.ok(band.querySelector('a[href="tel:+18156801775"]'),slug);
  assert.doesNotMatch([...doc.querySelectorAll('.service-hero-actions,.service-trust,.service-steps,.service-cta-band')].map(n=>n.textContent).join(' '),/we guarantee|guaranteed|warranty|stand behind|fully insured|make it right/i,slug);
 }
});
