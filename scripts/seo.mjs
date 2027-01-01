import {businessIdentity} from '../lib/business-identity.js';
import {priorityServiceCities} from '../packages/domain/service-geography.mjs';
const profileLinks=[...businessIdentity.profiles,...Object.values(businessIdentity.social)].filter(Boolean);
export const WEBSITE_ORIGIN='https://www.yourneighborhoodserviceguy.com';
export const brand='Your Neighborhood Service Guy';
export const legalBusinessName=businessIdentity.legalName;
export const serviceCities=priorityServiceCities;
export const canonicalUrl=slug=>WEBSITE_ORIGIN+(slug?'/'+slug:'/');
const titles={
 '':'Small Home Repairs & Yard Help in DeKalb, IL',
 services:'Home & Yard Services | DeKalb to St. Charles, IL',
 pricing:'Home & Yard Estimates in DeKalb, IL',
 'careers/small-home-jobs':'Small Home Job Opportunities in DeKalb, IL',
 'careers/yard-work':'Yard Work Opportunities in DeKalb, IL',
 careers:'Home & Yard Careers in DeKalb, IL',
 about:'About Our DeKalb Area Home & Yard Service',
 request:'Request Home & Yard Service in DeKalb, IL',
 'service-area':'Service Area | St. Charles, Campton Hills & DeKalb',
 'farm-hand-dekalb-il':'Farm Hand Services for Planting & Harvest | DeKalb IL',
 'cleanout-dekalb-il':'Junk Removal & Cleanouts in DeKalb, IL',
 'handyman-dekalb-il':'Handyman Help & Small Home Repairs | DeKalb to St. Charles',
 'furniture-assembly-dekalb-il':'Furniture Assembly & Shelf Help in DeKalb, IL',
 'accessibility-home-safety-dekalb-il':'Grab Bars & Accessibility Help | DeKalb, IL',
 'lawn-mowing-dekalb-il':'Lawn Mowing in DeKalb, IL',
 'leaf-cleanup-dekalb-il':'Leaf Raking & Cleanup | DeKalb, Sycamore to St. Charles',
 'snow-removal-dekalb-il':'Snow Clearing & Driveway Snow Removal | DeKalb, IL',
 'realtors-property-managers':'Listing Prep & Rental Turnovers | DeKalb, IL',
 'business-community-partners':'Commercial Handyman for Landlords & Churches | DeKalb IL',
 'mulch-delivery-spreading-dekalb-il':'Mulch Pickup, Delivery & Spreading in DeKalb, IL',
 'mulch-yard-cleanup-dekalb-il':'Mulch & Yard Cleanup in DeKalb, IL',
 'concrete-pressure-washing-dekalb-il':'Concrete Pressure Washing in DeKalb, IL',
 'home-yard-help-sycamore-il':'Home & Yard Help in Sycamore, IL',
 'home-yard-help-cortland-il':'Home & Yard Help in Cortland, IL',
};
// Page-specific service entities describe the visible offer, never a separate location.
export const localServicePages={
 'farm-hand-dekalb-il':{name:'Seasonal farm hand services',description:'Seasonal farm hand labor for spring planting preparation, fall harvest support, farm cleanup and other agreed ground-level farm tasks from DeKalb toward St. Charles and surrounding Illinois communities; work is subject to safety review and availability.'},
 'cleanout-dekalb-il':{name:'Junk removal and cleanouts',description:'Residential junk removal and haul-away: furniture, mattresses, household appliances, single-item pickups and garage, basement, storage and move-out cleanouts. Priced by trailer space with disposal included in the estimate. Hazardous waste excluded.'},
 'handyman-dekalb-il':{name:'Small home jobs',description:'Furniture assembly, household setup and small home jobs within our published safety limits.'},
 'furniture-assembly-dekalb-il':{name:'Furniture assembly and shelves',description:'Boxed furniture assembly, closet, wall and storage shelves, curtain rods, household hardware and other lightweight hanging within our published safety limits.'},
 'accessibility-home-safety-dekalb-il':{name:'Accessibility help',description:'Grab bar installation, manual wheelchair and walker adjustments, lever door handles, lowered closet rods and shelves, bathroom safety setup and clear, well-lit paths. Practical home help, not a medical assessment.'},
 'lawn-mowing-dekalb-il':{name:'Residential lawn mowing',description:'One-time or recurring residential mowing, trimming, edging and blowing clippings off finished surfaces.'},
 'leaf-cleanup-dekalb-il':{name:'Leaf management',description:'Seasonal leaf management for residential yards and outdoor areas. The approach, timing and cost are reviewed with the customer.'},
 'snow-removal-dekalb-il':{name:'Residential snow clearing',alternateName:'Residential snow removal',description:'Driveway, sidewalk and entry snow clearing with hand shovels or a walk-behind snow blower. No salt, deicer or commercial plowing.'},
 'mulch-delivery-spreading-dekalb-il':{name:'Mulch pickup, delivery and spreading',description:'Arranged bulk or bagged mulch pickup, delivery and spreading, or spreading material already at home. Customers prepay the supplier for arranged pickup.'},
 'mulch-yard-cleanup-dekalb-il':{name:'Mulch spreading and garden-bed cleanup',description:'Mulch spreading, weed pulling and small garden-bed jobs. Customers prepay the supplier for arranged mulch pickup.'},
 'concrete-pressure-washing-dekalb-il':{name:'Concrete pressure washing',description:'Ground-level residential concrete driveway, walkway and patio washing with customer-supplied accessible outdoor water.'},
};
// Internal billing reference; never include these rates in public page metadata.
export const publishedRates=Object.freeze({standard:70,community:45});
export function seo(slug,title,description,media=null,howTo=null){
 const url=canonicalUrl(slug),origin=WEBSITE_ORIGIN+'/';
 const areaServed=serviceCities.map(name=>({'@type':'City',name:name+', Illinois',containedInPlace:{'@type':'State',name:'Illinois'}}));
 const organization={'@type':['LocalBusiness','HomeAndConstructionBusiness'],'@id':origin+'#business',name:legalBusinessName,alternateName:brand,legalName:businessIdentity.legalName,url:origin,logo:origin+'assets/logo.jpg',telephone:'+1-'+businessIdentity.phoneDisplay,email:businessIdentity.email,address:{'@type':'PostalAddress',addressLocality:'DeKalb',addressRegion:'IL',postalCode:'60115',addressCountry:'US'},image:[origin+'assets/logo.jpg',origin+'assets/neighbors-social.jpg'],openingHoursSpecification:{'@type':'OpeningHoursSpecification',dayOfWeek:businessIdentity.hours.days,opens:businessIdentity.hours.opens,closes:businessIdentity.hours.closes},...(profileLinks.length?{sameAs:profileLinks}:{}),contactPoint:{'@type':'ContactPoint',telephone:'+1-'+businessIdentity.phoneDisplay,contactType:'customer service',availableLanguage:'en'},description:'Owner-operated home and yard services based near DeKalb, Illinois, serving communities toward St. Charles. Fair hourly rates and agreed estimate caps.',hasMap:businessIdentity.googleReviewUrl.replace(/\/review$/,''),slogan:'We’re Here to Help.',areaServed};
 const pageId=url+'#page',breadcrumbId=url+'#breadcrumb';
 const graph=[organization,{'@type':'WebSite','@id':origin+'#website',url:origin,name:brand,publisher:{'@id':organization['@id']},inLanguage:'en-US'},{'@type':slug==='careers'?'CollectionPage':'WebPage','@id':pageId,url,name:titles[slug]||title,description,isPartOf:{'@id':origin+'#website'},about:{'@id':organization['@id']},inLanguage:'en-US',...(slug?{breadcrumb:{'@id':breadcrumbId}}:{})}];
 if(media){const imageId=url+'#service-image';graph.push({'@type':'ImageObject','@id':imageId,url:WEBSITE_ORIGIN+media.src,contentUrl:WEBSITE_ORIGIN+media.src,width:media.width,height:media.height,caption:media.alt});graph.find(node=>node['@id']===pageId).primaryImageOfPage={'@id':imageId};}

 if(slug==='business-community-partners'){
  const partnerId=url+'#partner-services';
  graph.find(node=>node['@id']===pageId).mainEntity={'@id':partnerId};
  graph.push({'@type':'Service','@id':partnerId,url,name:'Commercial handyman and property help',serviceType:'Commercial handyman, rental turnover and property punch-list services',description:'Owner-operated punch lists, rental turnovers, vacant-space cleanouts, small repairs, accessibility help and ground-level grounds upkeep for landlords, property managers, commercial building owners, offices, churches, builders and community organizations in DeKalb, Sycamore, Cortland, Elburn and St. Charles, Illinois. Free walkthrough and a written estimate before work starts.',audience:{'@type':'BusinessAudience',audienceType:'Landlords, property managers, commercial building owners, offices, churches, homebuilders, farm operators and community organizations'},provider:{'@id':organization['@id']},areaServed,mainEntityOfPage:{'@id':pageId}});
 }
 if(slug==='realtors-property-managers'){
  const partnerId=url+'#service';
  graph.find(node=>node['@id']===pageId).mainEntity={'@id':partnerId};
  graph.push({'@type':'Service','@id':partnerId,url,name:'Listing prep and rental turnover help',serviceType:'Property turnover and listing preparation',description:'Pre-listing punch lists, curb appeal, cleanouts, rental turnovers and seasonal upkeep for realtors, landlords and property managers.',audience:{'@type':'BusinessAudience',audienceType:'Realtors, landlords and property managers'},provider:{'@id':organization['@id']},areaServed,mainEntityOfPage:{'@id':pageId}});
 }
 const service=localServicePages[slug];
 if(service){
  const serviceId=url+'#service';
  graph.find(node=>node['@id']===pageId).mainEntity={'@id':serviceId};
  graph.push({'@type':'Service','@id':serviceId,url,name:service.name,description:service.description,serviceType:service.name,...(service.alternateName?{alternateName:service.alternateName}:{}),...(media?{image:{'@id':url+'#service-image'}}:{}),provider:{'@id':organization['@id']},areaServed,mainEntityOfPage:{'@id':pageId}});
 }
 if(howTo){const howId=url+'#howto';graph.find(node=>node['@id']===pageId).mainEntity={'@id':howId};graph.push({'@type':'HowTo','@id':howId,name:howTo.title,description:howTo.description,totalTime:howTo.isoTime||undefined,tool:howTo.tools.map(name=>({'@type':'HowToTool',name})),supply:howTo.parts.map(name=>({'@type':'HowToSupply',name})),step:howTo.steps.map((s,i)=>({'@type':'HowToStep',position:i+1,name:s.title,text:s.detail,url:url+'#step-'+(i+1)})),author:{'@id':organization['@id']},mainEntityOfPage:{'@id':pageId}});}
 if(slug==='careers'){const listId=url+'#opportunities';graph.find(node=>node['@id']===pageId).mainEntity={'@id':listId};graph.push({'@type':'ItemList','@id':listId,name:'Home and yard field-support opportunities',itemListElement:[['careers/small-home-jobs','Small home jobs · field support'],['careers/yard-work','Home & yard · field support']].map(([path,name],index)=>({'@type':'ListItem',position:index+1,name,url:canonicalUrl(path)}))});}
 if(slug)graph.push({'@type':'BreadcrumbList','@id':breadcrumbId,itemListElement:[{'@type':'ListItem',position:1,name:'Home',item:origin},...(slug.startsWith('careers/')?[{'@type':'ListItem',position:2,name:'Careers',item:canonicalUrl('careers')},{'@type':'ListItem',position:3,name:title,item:url}]:slug.startsWith('fix-it-guides/')?[{'@type':'ListItem',position:2,name:'Fix-it guides',item:canonicalUrl('fix-it-guides')},{'@type':'ListItem',position:3,name:title,item:url}]:[{'@type':'ListItem',position:2,name:title,item:url}])]});
 if(!slug||slug==='services'||slug==='service-area'){
  const services=[['help-around-the-home','Small home jobs','Furniture assembly, household setup, organizing and minor home jobs within our published limits.'],['accessibility-home-safety','Accessibility help','Grab bar installation, wheelchair and walker adjustments, lever handles and safer, easier-to-reach homes.'],['lawn-care','Lawn care','Residential mowing, trimming, edging and blowing clippings off finished surfaces.'],['leaf-management','Leaf management','Seasonal leaf management for residential lawns and outdoor areas; approach and timing agreed together.'],['mulch-material','Mulch pickup, delivery and spreading','Arranged bulk or bagged mulch pickup, delivery and spreading, or spreading mulch already at home. Supplier-prepaid materials; no material resale.'],['junk-cleanout','Household cleanout and removal','Manageable garage, basement and storage cleanouts; disposal fees may apply.'],['yard-and-garden','Yard and garden help','Weed pulling, small bush and flower planting, small bush trimming and arranged mulch pickup, delivery and application. No herbicides.'],['snow-clearing','Residential snow clearing','Residential driveways, sidewalks and entries. No salt, deicer or commercial plowing.'],['farm-hand','Farm hand services','One farm hand for spring planting preparation, fall harvest support, seasonal cleanup and other agreed farm tasks in DeKalb, St. Charles and nearby communities.'],['concrete-washing','Concrete pressure washing','Ground-level residential concrete driveways, walks and patios. The customer supplies accessible outdoor water.']];
  for(const [key,name,summary] of services)graph.push({'@type':'Service','@id':origin+'services#'+key,name,description:summary,provider:{'@id':organization['@id']},areaServed,serviceType:name,url:canonicalUrl('services')+'#'+key});
 }
 const base=titles[slug]||title,branded=base+' | '+brand;
 return {title:branded.length<=60?branded:base,url,schema:JSON.stringify({'@context':'https://schema.org','@graph':graph}).replaceAll('<','\\u003c')};
}
