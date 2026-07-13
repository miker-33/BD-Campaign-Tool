import type { Campaign, CampaignParticipant, Contact, FollowUpTask, SalesQualifiedLead, ScheduledCallback, SqlRank, User } from "./campaignTypes";

export const todayIso = () => new Date().toISOString().slice(0, 10);

export function effectiveCallbackStatus(callback: ScheduledCallback, now = new Date()): ScheduledCallback["status"] {
  if (!['Scheduled', 'Available to Call'].includes(callback.status)) return callback.status;
  const due = new Date(`${callback.callbackDate}T${callback.callbackTime || '00:00'}:00`);
  return due <= now ? "Available to Call" : "Scheduled";
}

export function callbackIsOverdue(callback: ScheduledCallback, now = new Date()) {
  if (effectiveCallbackStatus(callback, now) !== "Available to Call") return false;
  return callback.callbackDate < now.toISOString().slice(0, 10);
}

export function contactsAvailableToCaller(contacts: Contact[], callbacks: ScheduledCallback[], callerId: string, now = new Date()) {
  return [...contacts].filter((contact) => {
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

export function suggestedSqlDueDate(rank: SqlRank, from = new Date()) {
  const due = new Date(from);
  if (rank === "Gold") {
    let added = 0;
    while (added < 2) { due.setDate(due.getDate() + 1); if (![0, 6].includes(due.getDay())) added += 1; }
  } else due.setDate(due.getDate() + (rank === "Silver" ? 7 : 30));
  return due.toISOString().slice(0, 10);
}

export function suggestedSqlAssignee(campaign: Campaign, selectedAssigneeId: string | undefined, accountOwnerId: string | undefined, contactOwnerId: string | undefined) {
  return selectedAssigneeId || accountOwnerId || contactOwnerId || campaign.ownerId;
}

export function validRequiredTask(task: Partial<FollowUpTask>) {
  return Boolean(task.title?.trim() && task.assignedUserId && task.dueDate && task.taskType && task.description?.trim());
}

export function canSubmitSql(sql: Partial<SalesQualifiedLead>, task: Partial<FollowUpTask>) {
  return Boolean(sql.opportunityNeed?.trim() && sql.relevantProduct?.trim() && sql.timing?.trim() && sql.agreedNextStep?.trim() && sql.assignedUserId && validRequiredTask(task));
}

export function sqlsWithoutTasks(sqls: SalesQualifiedLead[], tasks: FollowUpTask[]) {
  const taskIds = new Set(tasks.map((task) => task.id));
  return sqls.filter((sql) => !sql.requiredTaskId || !taskIds.has(sql.requiredTaskId));
}
