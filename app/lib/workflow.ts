import type { AuditEvent, AuditSource, CallResult, CallStatus, Campaign, CampaignContactState, CampaignParticipant, Contact, RecordAssignment, SalesQualifiedLead, ScheduledCallback, User } from "./campaignTypes";

export const callStatuses: CallStatus[] = ["Not Started", "Connected", "Not Connected", "Voicemail", "Callback", "Invalid"];

export type CampaignReadiness = { ready: boolean; reasons: string[] };

export function campaignReadinessFromCounts(
  campaign: Campaign,
  callerCount: number,
  contactCount: number,
  today = new Date().toISOString().slice(0, 10),
): CampaignReadiness {
  const reasons: string[] = [];
  if (campaign.status === "Draft" || campaign.status === "Pending Approval") {
    reasons.push(`Campaign is still ${campaign.status}.`);
  } else if (!["Approved", "Active"].includes(campaign.status)) {
    reasons.push(`Campaign is ${campaign.status}.`);
  }
  const launchDate = campaign.expectedStartDate || campaign.startDate || "";
  if (launchDate && launchDate > today) reasons.push(`Start date has not arrived (${launchDate}).`);
  if (!campaign.name.trim()) reasons.push("Campaign name is missing.");
  if (!campaign.targetMarket.trim()) reasons.push("Market or target audience is missing.");
  if (!campaign.ownerId) reasons.push("Campaign owner is missing.");
  if (callerCount < 1) reasons.push("No callers are assigned.");
  if (contactCount < 1) reasons.push("No contacts are available.");
  return { ready: reasons.length === 0, reasons };
}

export function campaignReadiness(
  campaign: Campaign,
  participants: CampaignParticipant[],
  contacts: Contact[],
  today?: string,
) {
  const callerCount = participants.filter((item) =>
    item.campaignId === campaign.id && item.participationType === "Caller" && item.active
  ).length;
  const contactCount = campaign.contactIds
    ? campaign.contactIds.filter((id) => contacts.some((contact) => contact.id === id)).length
    : contacts.filter((contact) => campaign.accountIds.includes(contact.accountId)).length;
  return campaignReadinessFromCounts(campaign, callerCount, contactCount, today);
}

export function mapCallStatus(value: string): CallStatus {
  const normalized = value.toLowerCase();
  if (["connected"].includes(normalized)) return "Connected";
  if (["voicemail"].includes(normalized)) return "Voicemail";
  if (["callback", "callback scheduled", "callback due"].includes(normalized)) return "Callback";
  if (["invalid", "invalid number", "unavailable"].includes(normalized)) return "Invalid";
  if (["not connected", "attempted", "no answer", "skipped"].includes(normalized)) return "Not Connected";
  return "Not Started";
}

export function callStatusFromResult(result: CallResult): CallStatus { return mapCallStatus(result); }

export function accountAssigneeId(assignments: RecordAssignment[], campaignId: string, accountId: string) {
  return assignments.find((item) => item.campaignId === campaignId && item.recordType === "Account" && item.recordId === accountId)?.userId;
}

export function inheritedCallerId(contact: Contact, campaignId: string, assignments: RecordAssignment[]) {
  return accountAssigneeId(assignments, campaignId, contact.accountId);
}

export function isCampaignOwnerOrAdmin(user: User, campaign: Campaign) {
  return user.role === "System Admin" || campaign.ownerId === user.id;
}

export function isCampaignCaller(userId: string, campaignId: string, participants: CampaignParticipant[]) {
  return participants.some((item) => item.userId === userId && item.campaignId === campaignId && item.participationType === "Caller" && item.active);
}

export function canManageAccountAssignments(user: User, campaign: Campaign) { return isCampaignOwnerOrAdmin(user, campaign); }

export function canEditCallingFields(user: User, campaign: Campaign, contact: Contact, assignments: RecordAssignment[], participants: CampaignParticipant[]) {
  return isCampaignOwnerOrAdmin(user, campaign) || (isCampaignCaller(user.id, campaign.id, participants) && inheritedCallerId(contact, campaign.id, assignments) === user.id);
}

export function assignAccountsToCaller(assignments: RecordAssignment[], campaignId: string, accountIds: string[], callerId: string | undefined, assignedByUserId: string, timestamp: string) {
  const selected = new Set(accountIds);
  const retained = assignments.filter((item) => !(item.campaignId === campaignId && item.recordType === "Account" && selected.has(item.recordId)));
  if (!callerId) return retained;
  return [...retained, ...accountIds.map((recordId, index) => ({id:`assignment-${timestamp}-${index}`,campaignId,recordType:"Account" as const,recordId,userId:callerId,assignedAt:timestamp,assignedByUserId}))];
}

export function effectiveCallStatus(state: CampaignContactState | undefined, callback: ScheduledCallback | undefined, now = new Date()): CallStatus {
  if (callback && ["Scheduled", "Available to Call"].includes(effectiveCallbackStatus(callback, now))) return "Callback";
  return state?.callStatus ?? "Not Started";
}

export function sqlStatusForContact(sqls: SalesQualifiedLead[], contactId: string) {
  const related = sqls.filter((sql) => sql.contactId === contactId).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  return {label: related[0]?.status ?? (related[0] ? "Submitted" : "No SQL"), count: related.length};
}

export function createAuditEvent(input: Omit<AuditEvent,"id"|"timestamp"> & {timestamp?:string}): AuditEvent {
  const timestamp=input.timestamp??new Date().toISOString();
  return {...input,id:`audit-${timestamp}-${Math.random().toString(36).slice(2,8)}`,timestamp};
}

export function assignmentAuditEvents(campaignId:string, accountIds:string[], contacts:Contact[], assignments:RecordAssignment[], callerId:string|undefined, userId:string, source:AuditSource, timestamp:string) {
  const bulkOperationId=`bulk-${timestamp}`;
  const events:AuditEvent[]=[createAuditEvent({campaignId,accountId:accountIds[0]??"",fieldChanged:"Account assignment",previousValue:`${accountIds.length} account(s)`,newValue:callerId??"Unassigned",userId,source,timestamp,bulkOperationId})];
  for(const accountId of accountIds){const previous=accountAssigneeId(assignments,campaignId,accountId)??"Unassigned";for(const contact of contacts.filter((item)=>item.accountId===accountId))events.push(createAuditEvent({campaignId,accountId,contactId:contact.id,fieldChanged:"Assigned Caller",previousValue:previous,newValue:callerId??"Unassigned",userId,source,timestamp,bulkOperationId}));}
  return events;
}

export const todayIso = () => new Date().toISOString().slice(0, 10);

export function effectiveCallbackStatus(callback: ScheduledCallback | undefined, now = new Date()): ScheduledCallback["status"] {
  if (!callback) return "Cancelled";
  if (!['Scheduled', 'Available to Call'].includes(callback.status)) return callback.status;
  const due = new Date(`${callback.callbackDate}T${callback.callbackTime || '00:00'}:00`);
  return due <= now ? "Available to Call" : "Scheduled";
}

export function callbackIsOverdue(callback: ScheduledCallback, now = new Date()) {
  if (effectiveCallbackStatus(callback, now) !== "Available to Call") return false;
  return callback.callbackDate < now.toISOString().slice(0, 10);
}

export function contactsAvailableToCaller(contacts: Contact[], callbacks: ScheduledCallback[], callerId: string, now = new Date(), assignments: RecordAssignment[] = [], campaignId?: string) {
  return [...contacts].filter((contact) => {
    if (campaignId && inheritedCallerId(contact, campaignId, assignments) !== callerId) return false;
    const pending = callbacks.find((callback) => callback.contactId === contact.id && ["Scheduled", "Available to Call"].includes(callback.status));
    return !pending || (pending.assignedCallerId === callerId && effectiveCallbackStatus(pending, now) === "Available to Call");
  }).sort((a, b) => {
    const aDue = callbacks.some((callback) => callback.contactId === a.id && callback.assignedCallerId === callerId && effectiveCallbackStatus(callback, now) === "Available to Call");
    const bDue = callbacks.some((callback) => callback.contactId === b.id && callback.assignedCallerId === callerId && effectiveCallbackStatus(callback, now) === "Available to Call");
    return Number(bDue) - Number(aDue);
  });
}

export function campaignCallers(campaignId: string, participants: CampaignParticipant[], users: User[]) {
  const ids = new Set(participants.filter((p) => p.campaignId === campaignId && p.participationType === "Caller" && p.active && p.includedInCallerLeaderboard).map((p) => p.userId));
  return users.filter((user) => ids.has(user.id));
}

export function canSubmitSql(sql: Pick<Partial<SalesQualifiedLead>, "additionalNotes">) {
  return Boolean(sql.additionalNotes?.trim());
}
