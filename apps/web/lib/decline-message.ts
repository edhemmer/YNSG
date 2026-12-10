export const declineReasons=[['time','Date or time unavailable'],['service','Service not offered'],['area','Outside service area'],['other','Other / write my own']] as const;
export type DeclineReason=typeof declineReasons[number][0];
export function declineExplanation(reason:DeclineReason){
 return {time:'We’re not available on the date or time you asked for. If your schedule is flexible, reply with a few other days that work and we’ll find a time.',service:'This project falls outside the services we offer, so we won’t be able to take it on.',area:'This address is outside the area we currently serve, so we can’t schedule a visit for it.',other:''}[reason];
}
export const YNSG_ORGANIZATION='a933d657-14d3-46b6-85e6-21d973e4ed97';
export function futureProjectInvitation(organization?:string){return organization===YNSG_ORGANIZATION?`If anything else comes up around your home or yard, we’d be glad to help with a future project. We handle:\n• Lawn mowing, trimming and leaf management\n• Weed pulling, mulch, planting and small bush trimming\n• Handyperson jobs like furniture assembly, doors and other small fixes\n• Junk removal and cleanouts\n• Accessibility help, like grab bars\n• Snow clearing\n\nSee services and limits:\nhttps://www.yourneighborhoodserviceguy.com/services`:'';}
export function declineSignature(organization?:string){return organization===YNSG_ORGANIZATION?'Best regards,\nEd Hemmer\nYour Neighborhood Service Guy':'';}
export function serviceNotOfferedDraft(name:string,organization:string){return {subject:'Thank you for thinking of Your Neighborhood Service Guy',body:`Hi ${name.trim().split(/\s+/)[0]||'there'},\n\nThank you for reaching out to Your Neighborhood Service Guy.\n\n${declineExplanation('service')}\n\n${futureProjectInvitation(organization)}\n\n${declineSignature(organization)}`};}
export function emailDraftUrl(email:string,subject:string,body:string){
 if(!/^[^\s@<>?,;:\r\n]+@[^\s@<>?,;:\r\n]+\.[^\s@<>?,;:\r\n]+$/.test(email)||/[\r\n]/.test(subject))return null;
 return 'mailto:'+encodeURIComponent(email)+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
}
