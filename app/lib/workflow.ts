import type { AuditEvent, AuditSource, CallLog, CallResult, Campaign, CampaignContactState, CampaignOutcome, CampaignParticipant, Contact, PhoneType, RecordAssignment, SalesQualifiedLead, SqlRank, User } from "./campaignTypes";

export const campaignOutcomes: CampaignOutcome[] = [
  "Not Called", "Not Connected", "Voicemail", "Connected",
  "SQL · Bronze", "SQL · Silver", "SQL · Gold",
  "Invalid Number", "No Action Required",
];
export const callResults: CallResult[] = ["Connected", "Not Connected", "Voicemail", "Invalid Number", "No Action Required"];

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

const outcomeRank: Record<CampaignOutcome, number> = {
  "Not Called": 0,
  "Not Connected": 1,
  "Voicemail": 2,
  "Connected": 3,
  "SQL · Bronze": 4,
  "SQL · Silver": 5,
  "SQL · Gold": 6,
  "Invalid Number": 7,
  "No Action Required": 7,
};

export function sqlOutcome(rank: SqlRank): CampaignOutcome {
  return `SQL · ${rank}` as CampaignOutcome;
}

export function isSqlOutcome(outcome: CampaignOutcome): boolean {
  return outcome.startsWith("SQL · ");
}

/** Determine whether a new attempt upgrades the durable campaign result. */
export function campaignOutcomeAfterCall(existing: CampaignOutcome, result: CallResult): CampaignOutcome {
  if (isSqlOutcome(existing)) return existing;
  if (existing === "Invalid Number" || existing === "No Action Required") return existing;
  return outcomeRank[result] >= outcomeRank[existing] ? result : existing;
}

/** SQL rank can only be introduced or upgraded by a successful SQL operation. */
export function campaignOutcomeAfterSql(existing: CampaignOutcome, rank: SqlRank): CampaignOutcome {
  const incoming = sqlOutcome(rank);
  if (!isSqlOutcome(existing)) return incoming;
  return outcomeRank[incoming] > outcomeRank[existing] ? incoming : existing;
}

export function reopenCampaignContact(): CampaignOutcome {
  return "Not Called";
}

export function hasUnsavedCallChanges(input: { selectedOutcome?: CallResult; note: string; callbackRequired: boolean; initialCallbackRequired: boolean }) {
  return Boolean(input.selectedOutcome || input.note.trim() || input.callbackRequired !== input.initialCallbackRequired);
}

export function prepareCallSave(input: {
  id: string; campaignId: string; accountId: string; contactId: string; userId: string;
  phoneType: PhoneType; phoneNumber: string; result: CallResult; note: string;
  callbackRequired: boolean; timestamp: string; existingOutcome: CampaignOutcome; advance: boolean;
}) {
  const callLog: CallLog = {
    id: input.id, campaignId: input.campaignId, accountId: input.accountId,
    contactId: input.contactId, userId: input.userId, phoneType: input.phoneType,
    phoneNumber: input.phoneNumber, result: input.result, note: input.note.trim(),
    callbackRequired: input.callbackRequired, timestamp: input.timestamp,
  };
  return {
    callLogs: [callLog],
    campaignOutcome: campaignOutcomeAfterCall(input.existingOutcome, input.result),
    callbackRequired: input.callbackRequired,
    advance: input.advance,
  };
}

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

export function effectiveCampaignOutcome(state: CampaignContactState | undefined): CampaignOutcome {
  return state?.campaignOutcome ?? "Not Called";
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

export function isInNormalCallingQueue(state: CampaignContactState | undefined): boolean {
  const outcome = effectiveCampaignOutcome(state);
  return Boolean(state?.callbackRequired) || ["Not Called", "Not Connected", "Voicemail"].includes(outcome);
}

export function contactsAvailableToCaller(contacts: Contact[], states: CampaignContactState[], callerId: string, assignments: RecordAssignment[] = [], campaignId?: string) {
  return [...contacts].filter((contact) => {
    if (campaignId && inheritedCallerId(contact, campaignId, assignments) !== callerId) return false;
    return isInNormalCallingQueue(states.find((item) => item.contactId === contact.id && (!campaignId || item.campaignId === campaignId)));
  }).sort((a, b) => {
    const aCallback = states.some((state) => state.contactId === a.id && state.callbackRequired);
    const bCallback = states.some((state) => state.contactId === b.id && state.callbackRequired);
    return Number(bCallback) - Number(aCallback);
  });
}

export function campaignCallers(campaignId: string, participants: CampaignParticipant[], users: User[]) {
  const ids = new Set(participants.filter((p) => p.campaignId === campaignId && p.participationType === "Caller" && p.active && p.includedInCallerLeaderboard).map((p) => p.userId));
  return users.filter((user) => ids.has(user.id));
}

export function canSubmitSql(sql: Pick<Partial<SalesQualifiedLead>, "additionalNotes">) {
  return Boolean(sql.additionalNotes?.trim());
}
