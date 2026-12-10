import {futureProjectInvitation,declineSignature} from './decline-message.ts';
import {emailLayout,emailParagraph,emailButton,emailSignedText,type EmailIdentity} from '../../../lib/email-layout.js';
type RequestContact = {
  name?: string; email: string; phone?: string; street?: string; city?: string;
};
export function requestDeclinedMessage(company: string, request: RequestContact, identity?:EmailIdentity, reason?:string, organization?:string) {
  const invitation=futureProjectInvitation(organization);
  const signature=declineSignature(organization);
  const signedIdentity=signature?{...identity,ownerName:''}:identity;
  const body = `Hi ${String(request.name||"").trim().split(/\s+/)[0] || "there"},\n\nThank you for reaching out to ${company}.\n\n${reason||"We won’t be able to take on this particular project, but thank you for thinking of us."}\n\nNothing has been scheduled for this request.${invitation?'\n\n'+invitation:''}\n\nQuestions? Just reply to this email.${signature?'\n\n'+signature:''}`;
  return {
    to: request.email,
    subject: "About your service request",
    body:emailSignedText(body,signedIdentity),
    html:emailLayout(company,'An update on your request','An update from '+company,body.split('\n\n').map(block=>block==='See services and limits:\nhttps://www.yourneighborhoodserviceguy.com/services'?emailButton('Explore home & yard services','https://www.yourneighborhoodserviceguy.com/services'):emailParagraph(block )).join(''),signedIdentity),
  };
}
