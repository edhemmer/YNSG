# YNSG Ad Set — December 2026

34 finished ad images: 6 campaigns, English and Spanish (Service Saturday is English only), 3 Meta placements each, plus the Service Saturday link preview.

**The look is homemade on purpose.** The goal is ads that look like a local owner made them, not the glossy, over-colored AI template everyone else is running. Two plain looks are mixed through the set:
- **Photo ads** (trusted neighbor, accessibility, leaf before/after): the real job photo as taken, with no color wash, plus a plain white strip with the logo, one line, the website and the phone.
- **Flyer ads** (holiday-ready, winter list, Service Saturday): a simple white paper flyer with a headline, a short list, the phone and website, and sometimes one snapshot.

No pill badges, gradients, glow, drop shadows or big buttons. Every ad shows the website, written as **YourNeighborhoodServiceGuy.com** and a little larger than the phone number, **815-680-1775**. Nothing claims insurance or certification, and nothing promises "no trip charge."

| Size | Use it for | Text safe zone |
|---|---|---|
| `square-1080x1080` | Facebook/Instagram feed, Marketplace, Google Business posts | 108px margins kept |
| `portrait-1080x1350` | **Best for feed**: takes the most screen on phones | 135px margins kept |
| `story-1080x1920` | Stories and Reels covers | Copy stays between 269px from the top and 672px from the bottom (Meta UI zones) |

**Spanish ads:** the website is English-only right now. Run the `-es-` versions only when you're ready to take a Spanish-speaking customer's request: a translated text thread is fine, but reply in Spanish. Kane County is 33.5% Hispanic, and 32% of households there speak a language other than English at home (Census QuickFacts), so this audience is large and competitors underserve it.

---

## 1. Accessibility help (`accessibility/`) — run year-round
**Photo:** real wheelchair adjustment; resident's personal photos blurred, no faces.
**Primary text (EN):** Grab bars, wheelchair and walker tune-ups, lever handles and lower closet shelves. Practical help so you or someone you love can get around home more easily. Seniors 70+, veterans, single parents and neighbors with disabilities can ask for our $45/hr Community Rate.
**Headline:** Accessibility help around the house
**Description:** Clear estimates · DeKalb to St. Charles
**Primary text (ES):** Barras de apoyo, ajuste de sillas de ruedas y andaderas, manijas de palanca y repisas más bajas. Ayuda práctica para que usted o un ser querido se mueva con más facilidad en casa. Mayores de 70, veteranos, padres solteros y personas con discapacidad pueden pedir nuestra Tarifa Comunitaria de $45/hora.
**Headline (ES):** Ayuda de accesibilidad en casa
**Landing page:** /accessibility-home-safety-dekalb-il
**Who to target:** adult children ages 40–65 within 25 miles (they book for parents), plus ages 65+. Also share in caregiver and senior Facebook groups, and leave printed copies at senior centers, the VFW and the American Legion.

## 2. Leaf before/after (`leaf-before-after/`) — run now through early December
**Primary text (EN):** Same driveway, same afternoon. Walks, drives and beds cleared, and you approve the estimate and a not-to-exceed cap before we start.
**Headline:** Leaf season, handled
**Primary text (ES):** La misma entrada, la misma tarde. Banquetas, entradas y jardineras limpias, y usted aprueba el presupuesto y un límite de costo antes de empezar.
**Landing page:** /leaf-cleanup-dekalb-il

## 3. Holiday-ready visit (`holiday-ready/`) — **stop running after December 24**
**Primary text (EN):** Guests coming? One two-hour visit: shelves, pictures, curtain rods, furniture and small fixes. $140, or $90 at the Community Rate. Through December 24.
**Headline:** Holiday-ready in one visit
**Primary text (ES):** ¿Vienen visitas? Una visita de dos horas: repisas, cuadros, cortineros, muebles y arreglos pequeños. $140, o $90 con la Tarifa Comunitaria. Hasta el 24 de diciembre.
**Landing page:** /handyman-dekalb-il

## 4. Trusted neighbor (`trusted-neighbor/`) — always-on brand ad
**Primary text (EN):** Locally owned home and yard help from DeKalb to St. Charles. Clear estimates, and you approve a not-to-exceed cap before any work begins.
**Headline:** Your neighbor. Your service guy.
**Primary text (ES):** Ayuda local para el hogar y el jardín, de DeKalb a St. Charles. Presupuestos claros, y usted aprueba un límite de costo antes de empezar.

## 5. Winter list (`winter-list/`) — run now until the first snow
**Primary text (EN):** Get on our snow clearing list before the first storm: driveways, walks and entries, priced per visit. We come out when 2 inches or more falls.
**Headline:** Snow clearing. Get on our list.
**Primary text (ES):** Apúntese en nuestra lista de limpieza de nieve antes de la primera nevada: entradas, banquetas y accesos, con precio por visita. Vamos cuando caen 2 pulgadas o más.
**Landing page:** /snow-removal-dekalb-il

## 6. Service Saturday (`service-saturday/`) — run until entries close
Post copy and Facebook giveaway rules are in `marketing/campaigns/service-saturday/facebook-post.md`. The images take their dates from `site/data/service-saturday.js` (entries close January 17, drawing January 19, work January 23, 2027).

---

## Running them on a small budget
- **Start with $5–$10/day per campaign**, and run only two campaigns at a time: Accessibility plus whichever seasonal ad fits (Leaf now, then Holiday, then Winter). In Ads Manager, choose a **25-mile radius around DeKalb + St. Charles**, the **Leads** or **Traffic** objective, and Advantage+ placements, and upload all 3 sizes so Meta uses the right one per spot.
- **Free first:** post every ad organically on your Facebook Page, in Google Business Profile updates, Nextdoor and local Facebook groups (follow each group's rules) before you pay to boost anything.
- **Judge after 7 days:** keep the ad with the lowest cost per request, then pause the rest.
- Paid ads cost money. Per your rule, nothing here was purchased or scheduled. You decide the budget in Meta Business Suite.

## Rebuilding or adding ads
The generator in `marketing/tools/ad-generator/` renders every size and language from the photo library. It stops with an error if any text spills out of its space.
```
cd marketing/tools/ad-generator
npm i --no-save @fontsource/outfit playwright
node make-ads.cjs ../../job-photos ../../ads --share ../../../site/assets/service-saturday-share.jpg
cp ../../../site/assets/service-saturday-share.jpg ../../ads/service-saturday/ynsg-service-saturday-en-share-1200x630.jpg
```
Edit the `ADS` list in `make-ads.cjs` to change copy, swap photos or add a campaign (`look: 'photo'` or `look: 'flyer'`). Keep it plain: real photos, short honest lines, no badges or effects.
