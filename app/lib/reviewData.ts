import type { Campaign, FollowUpTask, SalesQualifiedLead, User } from "./campaignTypes";
import { buildCampaignData } from "./fixtureFactory";

export const REVIEW_ADMIN_ID = "review-user-owner";
export const REVIEW_OWNER_ID = "review-user-campaign-owner";

export function createReviewData() {
  const data = buildCampaignData("review-", true);
  data.users[0] = { ...data.users[0], name: "Review Admin", email: "review.admin@example.com" };
  const campaignOwner: User = {
    id: REVIEW_OWNER_ID,
    name: "Campaign Owner",
    email: "campaign.owner@example.com",
    role: "User",
  };
  data.users.splice(1, 0, campaignOwner);
  data.users = data.users.map((user) =>
    user.id === "review-user-caller-1" ? { ...user, name: "Caller One" } :
    user.id === "review-user-caller-2" ? { ...user, name: "Caller Two" } :
    user.id === "review-user-followup-1" ? { ...user, name: "Follow-up Assignee" } : user,
  );

  data.campaigns = data.campaigns.map((campaign) => ({ ...campaign, ownerId: REVIEW_OWNER_ID }));
  data.participants = data.participants.map((participant) =>
    participant.participationType === "Owner" ? { ...participant, userId: REVIEW_OWNER_ID } : participant,
  );

  const campaignTemplate = data.campaigns[0];
  const extraCampaigns: Campaign[] = [
    { ...campaignTemplate, id: "review-campaign-draft", name: "Northern Service Outreach", status: "Draft", locked: true, expectedStartDate: "2026-08-15", startDate: undefined, accountIds: [], launchNotes: "Draft audience and message review." },
    { ...campaignTemplate, id: "review-campaign-approved", name: "Municipal Fleet Readiness", status: "Approved", locked: false, expectedStartDate: "2026-07-21", startDate: undefined, accountIds: ["review-account-4"], launchNotes: "Approved and ready for caller assignment." },
    { ...campaignTemplate, id: "review-campaign-completed", name: "Spring Aggregate Follow-up", status: "Completed", locked: true, expectedStartDate: "2026-04-01", startDate: "2026-04-01", accountIds: ["review-account-2"], launchNotes: "Completed review campaign with final results." },
  ];
  data.campaigns.push(...extraCampaigns);

  const taskTemplate = data.followUpTasks[0];
  const extraTasks: FollowUpTask[] = [
    { ...taskTemplate, id: "review-task-gold", sqlId: "review-sql-gold", title: "Prepare quote and book meeting", taskType: "Prepare quote", assignedUserId: "review-user-followup-1", priority: "High", dueDate: "2026-07-12", status: "In Progress" },
    { ...taskTemplate, id: "review-task-bronze", sqlId: "review-sql-bronze", title: "Schedule site visit", taskType: "Schedule site visit", assignedUserId: REVIEW_OWNER_ID, priority: "Low", dueDate: "2026-07-24", status: "Open" },
    { ...taskTemplate, id: "review-task-caller", sqlId: undefined, title: "Confirm operating hours", taskType: "Contact customer", assignedUserId: "review-user-caller-2", priority: "Medium", dueDate: "2026-07-18", status: "Open" },
  ];
  data.followUpTasks.push(...extraTasks);

  const sqlTemplate = data.salesQualifiedLeads[0];
  const extraSqls: SalesQualifiedLead[] = [
    { ...sqlTemplate, id: "review-sql-gold", rank: "Gold", status: "Qualified", assignedUserId: "review-user-followup-1", requiredTaskId: "review-task-gold", opportunityNeed: "Immediate replacement due to uptime risk", additionalNotes: "Immediate replacement needed because of uptime risk. Customer wants a comparable wheel loader and current supplier alternatives. Quote and meeting are the agreed next steps." },
    { ...sqlTemplate, id: "review-sql-bronze", rank: "Bronze", status: "Nurture", assignedUserId: REVIEW_OWNER_ID, requiredTaskId: "review-task-bronze", opportunityNeed: "Early planning for next season", additionalNotes: "Early planning for next season. Product and supplier options are still open. Reconnect after the site visit to confirm timing and requirements." },
  ];
  data.salesQualifiedLeads.push(...extraSqls);
  return data;
}

export const reviewData = createReviewData();
