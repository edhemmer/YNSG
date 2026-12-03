// YNSG ad generator: plain, homemade-looking ads built from real job photos.
// Two looks, on purpose, so the set doesn't read like one template:
//   photo  – the job photo as taken (no color wash), with a plain white strip for the words
//   flyer  – a simple paper flyer: headline, a short list, phone and website, maybe one snapshot
// No pill chips, gradients, glow, drop shadows or big CTA buttons. Website is written a little
// larger than the phone number. Every image matches the words on it.
//
// usage: node make-ads.cjs <photosDir> <outDir> [onlyId] [--share <path>]
//   --share writes the 1200x630 Service Saturday link preview used by the website.
// Fonts: npm i --no-save @fontsource/outfit playwright   (CHROME_PATH=/path/to/chrome to use a local Chrome)
const {chromium} = require('playwright');
const path = require('path'), fs = require('fs');
const args = process.argv.slice(2);
const shareAt = args.indexOf('--share'), shareOut = shareAt >= 0 ? path.resolve(args[shareAt + 1]) : null;
const [photosArg, outArg, only] = args.filter((a, i) => a !== '--share' && i !== shareAt + 1);
const photos = path.resolve(photosArg), out = path.resolve(outArg);
const here = __dirname;
const fontDir = [path.join(here, 'node_modules/@fontsource/outfit/files'), path.join(here, '../../../node_modules/@fontsource/outfit/files')].find(d => fs.existsSync(d));
const font = w => 'file://' + path.join(fontDir, `outfit-latin-${w}-normal.woff2`);
const logo = 'file://' + path.join(here, 'logo-trim.png');
const ph = n => 'file://' + path.join(photos, fs.readdirSync(photos).find(f => f.endsWith('-' + n + '.jpg')));

const SIZES = {square: [1080, 1080], portrait: [1080, 1350], story: [1080, 1920]};
const WEB = 'YourNeighborhoodServiceGuy.com', PHONE = '815-680-1775';
const CALL = {en: 'Call', es: 'Llame al'};

const ADS = [
 {id: 'trusted-neighbor', look: 'photo', photo: '22', focal: {square: '50% 30%', portrait: '50% 30%', story: '50% 30%'},
  en: {h: 'Your neighbor. Your service guy.', sub: 'Home and yard help from DeKalb to St. Charles. You get a clear estimate before any work starts.'},
  es: {h: 'Su vecino de confianza para el hogar.', sub: 'Ayuda para la casa y el jardín, de DeKalb a St. Charles. Usted recibe un presupuesto claro antes de empezar.'}},
 {id: 'accessibility', look: 'photo', photo: '05', focal: {square: '40% 22%', portrait: '40% 28%', story: '40% 30%'},
  en: {h: 'Grab bars, wheelchair tune-ups and other accessibility help.', sub: '$45/hr Community Rate for seniors 70+, veterans, single parents and neighbors with disabilities.'},
  es: {h: 'Barras de apoyo, ajuste de sillas de ruedas y más ayuda de accesibilidad.', sub: 'Tarifa Comunitaria de $45/hora para mayores de 70, veteranos, padres solteros y personas con discapacidad.'}},
 {id: 'leaf-before-after', look: 'photo', split: ['17', '10'], focal: {square: '50% 60%', portrait: '50% 60%', story: '50% 60%'},
  en: {h: 'Same driveway, same afternoon.', sub: 'Leaf cleanup for walks, drives and beds. You approve the estimate before we start.', before: 'Before', after: 'After'},
  es: {h: 'La misma entrada, la misma tarde.', sub: 'Limpieza de hojas en banquetas, entradas y jardineras. Usted aprueba el presupuesto antes de empezar.', before: 'Antes', after: 'Después'}},
 {id: 'holiday-ready', look: 'flyer', photo: '27', focal: '45% 18%',
  en: {h: 'Get the house holiday-ready in one visit.', list: ['Hang shelves and pictures', 'Put up curtain rods', 'Assemble furniture', 'Small fixes on your list'], note: '2-hour visit: $140, or $90 with the Community Rate. Through December 24.'},
  es: {h: 'Su casa lista para las fiestas en una visita.', list: ['Colgar repisas y cuadros', 'Instalar cortineros', 'Armar muebles', 'Arreglos pequeños de su lista'], note: 'Visita de 2 horas: $140, o $90 con la Tarifa Comunitaria. Hasta el 24 de diciembre.'}},
 {id: 'winter-list', look: 'flyer',
  en: {h: 'Snow clearing. Get on our list.', list: ['Driveways', 'Sidewalks and walkways', 'Steps and entries'], note: 'Priced per visit. We come out when 2 inches or more falls.'},
  es: {h: 'Limpieza de nieve. Apúntese en nuestra lista.', list: ['Entradas de auto', 'Banquetas y caminos', 'Escalones y accesos'], note: 'Precio por visita. Vamos cuando caen 2 pulgadas o más.'}},
 {id: 'service-saturday', look: 'flyer', langs: ['en'], photo: '28', focal: '50% 30%', saturday: true},
];

// Service Saturday copy follows the live dates in site/data/service-saturday.js.
async function saturdayCopy() {
 const {serviceSaturday: c} = await import('file://' + path.join(here, '../../../site/data/service-saturday.js'));
 const d = (iso, o) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', {timeZone: 'UTC', ...o});
 const md = iso => d(iso, {month: 'long', day: 'numeric'}), short = iso => d(iso, {month: 'short', day: 'numeric', year: 'numeric'});
 return {h: `Win ${c.hours} free hours of help around the house or yard.`,
  sub: `Nominate a neighbor who could use a hand, or enter for your own home. It’s free. A $${c.approximateValue} value.`,
  list: null, note: `Enter by ${md(c.entryDeadline)} at ${WEB}`,
  fine: `No purchase necessary. No cash value. One visit, labor only; non-transferable. Illinois residents 18+ in our service area. Entries ${short(c.startDate)} – ${short(c.entryDeadline)}. Drawing on or about ${short(c.drawingDate)} once at least ${c.minimumEntries} eligible entries are in; see Official Rules at ${WEB}/service-saturday-rules. Not sponsored by Facebook, Instagram, Meta or Nextdoor.`};
}

const base = (W, H) => `
 @font-face{font-family:Outfit;font-weight:400;src:url(${font(400)})}
 @font-face{font-family:Outfit;font-weight:500;src:url(${font(500)})}
 @font-face{font-family:Outfit;font-weight:700;src:url(${font(700)})}
 *{box-sizing:border-box;margin:0;padding:0}
 body{width:${W}px;height:${H}px;overflow:hidden;position:relative;font-family:Outfit,sans-serif;color:#1f2a33}
 .web{font-weight:700;color:#10283c}.phone{color:#3d4852}
 img[src$="logo-trim.png"]{mix-blend-mode:multiply}`;

function photoAd(ad, lang, size) {
 const [W, H] = SIZES[size], t = ad[lang], story = size === 'story';
 // Words sit in a plain white strip. In Stories it stays inside the safe zone (269px top, 672px bottom).
 const strip = {square: [730, 350], portrait: [960, 390], story: [850, 398]}[size];
 const [top, h] = strip, pad = size === 'square' ? 46 : 54;
 const imgs = ad.split
  ? `<div class="split"><figure><img src="${ph(ad.split[0])}" style="object-position:${ad.focal[size]}"><b>${t.before}</b></figure><figure><img src="${ph(ad.split[1])}" style="object-position:${ad.focal[size]}"><b>${t.after}</b></figure></div>`
  : `<img class="bg" src="${ph(ad.photo)}" style="object-position:${ad.focal[size]}">`;
 return `<!doctype html><html><head><meta charset="utf-8"><style>${base(W, H)}
 body{background:#fff;display:flex;flex-direction:column}
 .bg{flex:1;min-height:0;width:100%;object-fit:cover;display:block}
 .tail{flex:none;height:672px;display:flex;align-items:center;justify-content:center;border-top:1px solid #e6e1d8}.tail img{width:470px}
 .split{flex:1;min-height:0;display:grid;grid-template-columns:1fr 1fr;gap:6px;background:#fff}
 .split figure{position:relative;overflow:hidden}.split img{width:100%;height:100%;object-fit:cover;display:block}
 .split b{position:absolute;left:22px;top:${story ? 290 : 22}px;background:#fff;color:#1f2a33;font-weight:700;font-size:30px;padding:6px 16px}
 .strip{flex:none;min-height:${h}px;background:#fff;padding:${story ? 34 : 28}px ${pad}px;display:grid;grid-template-columns:${story ? '1fr' : (size === 'square' ? 200 : 230) + 'px 1fr'};gap:${size === 'square' ? 30 : 36}px;align-items:center}
 
 .strip img{width:100%}
 h1{font-weight:700;font-size:${size === 'square' ? 44 : 50}px;line-height:1.1;color:#10283c;margin-bottom:10px}
 p{font-size:${size === 'square' ? 26 : 29}px;line-height:1.28;color:#3d4852;margin-bottom:12px}
 .contact{font-size:${size === 'square' ? 27 : 30}px;line-height:1.25}.contact .web{display:block;font-size:${size === 'square' ? 31 : 34}px}
 </style></head><body>${imgs}
 <div class="strip">${story ? '' : `<img src="${logo}">`}<div><h1>${t.h}</h1><p>${t.sub}</p>
 <div class="contact"><span class="web">${WEB}</span><span class="phone">${CALL[lang]} ${PHONE}</span></div></div></div>${story ? `<div class="tail"><img src="${logo}"></div>` : ''}</body></html>`;
}

function flyerAd(ad, lang, size, t) {
 const [W, H] = SIZES[size], story = size === 'story', sq = size === 'square';
 const withPhoto = Boolean(ad.photo);
 // Story content stays between 269px from the top and 672px from the bottom.
 const box = story ? {top: 269, bottom: 672} : {top: 0, bottom: 0};
 const photoH = !withPhoto ? 0 : sq ? 330 : 330;
 const hSize = sq ? (withPhoto ? 62 : 92) : story ? (withPhoto ? 70 : 80) : withPhoto ? 72 : 100;
 return `<!doctype html><html><head><meta charset="utf-8"><style>${base(W, H)}
 body{background:#fff}
 .edge{position:absolute;inset:22px;border:3px solid #10283c}
 .wrap{position:absolute;left:${sq ? 70 : 78}px;right:${sq ? 70 : 78}px;top:${box.top + (sq ? 58 : 70)}px;bottom:${box.bottom + (sq ? 50 : 64)}px;display:flex;flex-direction:column}
 .logo{height:${sq ? (withPhoto ? 130 : 150) : story ? (withPhoto ? 130 : 0) : withPhoto ? 140 : 200}px;align-self:flex-start;margin-bottom:${sq ? 18 : 26}px}
 h1{font-weight:700;font-size:${hSize}px;line-height:1.06;color:#10283c;margin-bottom:${sq ? 14 : 20}px}
 .sub{font-size:${sq ? 30 : 36}px;line-height:1.3;color:#3d4852;margin-bottom:18px}
 .row{display:flex;gap:34px;align-items:flex-start}
 .snap{flex:0 0 ${sq ? 420 : 500}px;height:${photoH}px;background:#fff;padding:10px;border:1px solid #ddd6c8;transform:rotate(-1.2deg);margin-top:6px}
 .snap img{width:100%;height:100%;object-fit:cover;object-position:${ad.focal || '50% 50%'};display:block}
 .stack>.snap{flex:none;width:100%}.stack{display:flex;flex-direction:column;gap:${sq ? 16 : 26}px}
 ul{list-style:none;font-size:${withPhoto ? (sq ? 34 : 40) : sq ? 46 : story ? 42 : 54}px;line-height:1.25;color:#1f2a33}
 li{padding-left:1.1em;position:relative;margin-bottom:${sq ? 8 : 12}px}li:before{content:"–";position:absolute;left:0;color:#2f5b3f;font-weight:700}
 .note{font-size:${withPhoto ? (sq ? 29 : 36) : sq ? 34 : story ? 34 : 40}px;line-height:1.3;color:#1f2a33;font-weight:500}
 .foot{margin-top:auto;padding-top:${sq ? 18 : 28}px;border-top:2px solid #10283c}
 .foot .web{display:block;font-size:${sq ? 42 : 50}px}.foot .phone{font-size:${sq ? 34 : 40}px}
 .fine{font-size:${sq ? 14 : 16}px;line-height:1.35;color:#5c6670;margin-top:${sq ? 10 : 14}px}
 .biglogo{position:absolute;left:50%;top:${H - 600}px;width:520px;transform:translateX(-50%)}
 .low{position:absolute;left:120px;right:120px;top:${H - 640}px;height:560px;background:#fff;padding:12px;border:1px solid #ddd6c8;transform:rotate(1.4deg)}.low img{width:100%;height:100%;object-fit:cover;object-position:${ad.focal || '50% 50%'};display:block}
 </style></head><body><div class="edge"></div><div class="wrap">
 <img class="logo" src="${logo}">
 <h1>${t.h}</h1>${t.sub ? `<p class="sub">${t.sub}</p>` : ''}
 <div class="${!sq || !withPhoto ? 'stack' : 'row'}">
  ${withPhoto && !story ? `<div class="snap"><img src="${ph(ad.photo)}"></div>` : ''}
  <div class="stack">${t.list ? `<ul>${t.list.map(i => `<li>${i}</li>`).join('')}</ul>` : ''}${t.note ? `<p class="note">${t.note}</p>` : ''}</div>
 </div>
 <div class="foot"><span class="web">${WEB}</span><span class="phone">${CALL[lang]} ${PHONE}</span>${t.fine ? `<p class="fine">${t.fine}</p>` : ''}</div>
 </div>${story && withPhoto ? `<div class="low"><img src="${ph(ad.photo)}"></div>` : story ? `<img class="biglogo" src="${logo}">` : ''}</body></html>`;
}

function shareCard(ad, t) {
 return `<!doctype html><html><head><meta charset="utf-8"><style>${base(1200, 630)}
 body{background:#fff}.edge{position:absolute;inset:16px;border:3px solid #10283c}
 .ph{position:absolute;right:44px;top:44px;width:430px;height:542px;object-fit:cover;object-position:${ad.focal};border:10px solid #fff;outline:1px solid #ddd6c8;transform:rotate(1.2deg)}
 .c{position:absolute;left:56px;top:44px;width:640px;bottom:40px;display:flex;flex-direction:column}
 .logo{height:96px;align-self:flex-start;margin-bottom:14px}
 h1{font-weight:700;font-size:44px;line-height:1.08;color:#10283c;margin-bottom:12px}.sub{font-size:22px;line-height:1.3;color:#3d4852;margin-bottom:10px}
 .note{font-size:22px;font-weight:500}.foot{margin-top:auto}.foot .web{font-size:26px;margin-right:14px}.foot .phone{font-size:22px}
 .fine{font-size:11.5px;line-height:1.35;color:#5c6670;margin-top:8px}
 </style></head><body><div class="edge"></div><img class="ph" src="${ph(ad.photo)}"><div class="c"><img class="logo" src="${logo}">
 <h1>${t.h}</h1><p class="sub">${t.sub}</p><p class="note">${t.note}</p>
 <div class="foot"><span class="web">${WEB}</span><span class="phone">Call ${PHONE}</span><p class="fine">${t.fine}</p></div></div></body></html>`;
}

(async () => {
 const browser = await chromium.launch(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {});
 const saturday = await saturdayCopy();
 let n = 0;
 async function render(html, W, H, file) {
  const page = await browser.newPage({viewport: {width: W, height: H}, deviceScaleFactor: 1});
  const tmp = path.join(here, '_render.html'); fs.writeFileSync(tmp, html);
  await page.goto('file://' + tmp, {waitUntil: 'load'}); await page.evaluate(() => document.fonts.ready);
  // Nothing may spill past the page or out of its box.
  const bad = await page.evaluate(() => [...document.querySelectorAll('h1,p,ul,.web,.phone,.strip,.wrap > *')].filter(e => {const r = e.getBoundingClientRect(), p = e.parentElement.getBoundingClientRect(); return r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.bottom > p.bottom + 1;}).map(e => e.className || e.tagName));
  if (bad.length) throw Error(file + ' overflows: ' + bad.join(', '));
  fs.mkdirSync(path.dirname(file), {recursive: true});
  await page.screenshot({path: file, type: 'jpeg', quality: 90}); await page.close(); fs.rmSync(tmp); n++;
 }
 for (const ad of ADS) {
  if (only && ad.id !== only) continue;
  for (const lang of ad.langs || ['en', 'es']) for (const size of Object.keys(SIZES)) {
   const [W, H] = SIZES[size], t = ad.saturday ? saturday : ad[lang];
   const html = ad.look === 'photo' ? photoAd(ad, lang, size) : flyerAd(ad, lang, size, t);
   await render(html, W, H, path.join(out, ad.id, `ynsg-${ad.id}-${lang}-${size}-${W}x${H}.jpg`));
  }
 }
 if (shareOut) await render(shareCard(ADS.find(a => a.saturday), saturday), 1200, 630, shareOut);
 await browser.close(); console.log('rendered', n);
})().catch(e => {console.error(e.message); process.exit(1);});
