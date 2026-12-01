import type { Invitation } from "./types";

const inr = (n: number) => `INR ${n.toLocaleString("en-IN")}`;
const sign = "\n\nWarm regards,\nGlowleaf Creator Partnerships";

export const subj = (inv: Pick<Invitation, "inviteId">, rest: string) => `[${inv.inviteId}] ${rest}`;

export function invite(inv: Invitation) {
  return {
    subject: subj(inv, `Collaboration invite: ${inv.campaign}`),
    body:
      `Hi ${inv.creatorName},\n\n` +
      `We'd love to work with you on "${inv.campaign}" at Glowleaf.\n\n` +
      `What we'd ask you to deliver: ${inv.deliverables}\n` +
      `Posting deadline: ${inv.postDeadline}\n` +
      `Fee: ${inr(inv.standardFee)}\n\n` +
      `If this works for you, just reply "yes". If you'd like to discuss the fee, tell us the amount you have in mind. ` +
      `Please keep the invite ID ${inv.inviteId} in the subject when you reply.` +
      sign,
  };
}

export function counter(inv: Invitation) {
  return {
    subject: subj(inv, `Re: ${inv.campaign}: our best offer`),
    body:
      `Hi ${inv.creatorName},\n\nThank you for coming back to us. The most we can offer for "${inv.campaign}" is ${inr(inv.maxFee)}. ` +
      `If that works for you, reply "yes" and we'll lock it in.` + sign,
  };
}

export function confirm(inv: Invitation, fee: number) {
  return {
    subject: subj(inv, `Confirmed: ${inv.campaign}`),
    body:
      `Hi ${inv.creatorName},\n\nWonderful, it's a deal! "${inv.campaign}" is confirmed at ${inr(fee)}.\n\n` +
      `Deliverables: ${inv.deliverables}\nPosting deadline: ${inv.postDeadline}\n\nWe're excited to work with you.` + sign,
  };
}

export function politeNo(inv: Invitation) {
  return {
    subject: subj(inv, `Re: ${inv.campaign}`),
    body:
      `Hi ${inv.creatorName},\n\nThank you for your time and for considering "${inv.campaign}". ` +
      `Unfortunately ${inr(inv.maxFee)} is the most we're able to offer, so we won't be able to go ahead this time. ` +
      `We'd love to work together on a future campaign.` + sign,
  };
}

export function clarify(inv: Invitation) {
  return {
    subject: subj(inv, `Re: ${inv.campaign}: quick clarification`),
    body:
      `Hi ${inv.creatorName},\n\nThanks for your reply. We weren't completely sure what you meant. ` +
      `Could you tell us clearly whether you'd like to go ahead with "${inv.campaign}" at ${inr(inv.offeredFee)}, ` +
      `or let us know the fee you have in mind?` + sign,
  };
}

export function ackEscalation(inv: Invitation) {
  return {
    subject: subj(inv, `Re: ${inv.campaign}: we'll get back to you`),
    body:
      `Hi ${inv.creatorName},\n\nThanks for your reply. We've passed your request to our brand manager, who will come back to you directly. ` +
      `We haven't agreed to anything yet.` + sign,
  };
}

export function reminder(inv: Invitation) {
  return {
    subject: subj(inv, `Reminder: ${inv.campaign}`),
    body:
      `Hi ${inv.creatorName},\n\nA gentle reminder about our invitation for "${inv.campaign}" (${inr(inv.offeredFee)}). ` +
      `Could you let us know whether you'd like to go ahead? A quick "yes" or "no" is all we need.` + sign,
  };
}

export function escalationToManager(inv: Invitation, reason: string, creatorReply: string) {
  return {
    subject: `ESCALATION [${inv.inviteId}]`,
    body:
      `A creator reply needs your decision.\n\n` +
      `Invite: ${inv.inviteId}\nCreator: ${inv.creatorName} <${inv.creatorEmail}>\nCampaign: ${inv.campaign}\n` +
      `Standard fee: ${inr(inv.standardFee)} | Approved maximum: ${inr(inv.maxFee)}\n` +
      `Reason: ${reason}\n\n` +
      `The creator wrote:\n"""\n${creatorReply.slice(0, 2000)}\n"""\n\n` +
      `The system has not agreed to or refused this request. No further emails will be sent to this creator until you respond to them directly.`,
  };
}

export function summary(lines: string[]) {
  return {
    subject: "Creator outreach summary",
    body: lines.join("\n") + "\n",
  };
}

export function uploadRejected(errors: string[]) {
  return {
    subject: "Roster upload rejected: nothing was sent to creators",
    body:
      `The roster file you uploaded could not be processed, so no emails were sent to any creator.\n\n` +
      `Please fix the following and upload again:\n\n` +
      errors.map((e, i) => `${i + 1}. ${e}`).join("\n") + "\n",
  };
}
