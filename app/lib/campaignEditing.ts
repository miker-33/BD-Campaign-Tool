import { stableId } from "./campaignImport";
import type {
  Campaign, CampaignParticipant, CampaignStatus, ParticipationType, ProductSme, User,
} from "./campaignTypes";

export const campaignStatusOptions: CampaignStatus[] = ["Draft", "Pending Approval", "Approved", "Active", "Completed"];
export const productSmeContactMethods: ProductSme["preferredContactMethod"][] = ["Email", "Phone", "Teams"];

export type CampaignEditDraft = {
  name: string;
  description: string;
  objective: string;
  division: NonNullable<Campaign["division"]>;
  productFocus: string;
  targetCustomer: string;
  targetMarket: string;
  startDate: string;
  endDate: string;
  status: CampaignStatus;
  ownerId: string;
  instructions: string;
  launchNotes: string;
  callerIds: string[];
  followUpAssigneeIds: string[];
  localSalesRepresentativeIds: string[];
  productSmeParticipantIds: string[];
  productSme: ProductSme;
};

const emptyProductSme = (): ProductSme => ({
  name: "", title: "", phone: "", email: "", availability: "",
  preferredContactMethod: "Email", notes: "",
});

export function campaignEditDraft(
  campaign: Campaign,
  participants: CampaignParticipant[],
): CampaignEditDraft {
  const participantIds = (type: ParticipationType) => participants
    .filter((item) => item.campaignId === campaign.id && item.participationType === type && item.active)
    .map((item) => item.userId);
  return {
    name: campaign.name,
    description: campaign.description ?? campaign.summary,
    objective: campaign.goal,
    division: campaign.division ?? "Other",
    productFocus: campaign.productFocus ?? "",
    targetCustomer: campaign.targetCustomer ?? campaign.targetMarket,
    targetMarket: campaign.targetMarket,
    startDate: campaign.expectedStartDate || campaign.startDate || "",
    endDate: campaign.endDate ?? "",
    status: campaign.status,
    ownerId: campaign.ownerId,
    instructions: campaign.script.join("\n"),
    launchNotes: campaign.launchNotes,
    callerIds: participantIds("Caller"),
    followUpAssigneeIds: participantIds("Follow-up Assignee"),
    localSalesRepresentativeIds: participantIds("Local Sales Representative"),
    productSmeParticipantIds: participantIds("Product SME"),
    productSme: campaign.productSme ?? emptyProductSme(),
  };
}

export function validateCampaignEdit(draft: CampaignEditDraft, users: Pick<User, "id">[]) {
  if (!draft.name.trim()) return "Campaign name is required.";
  if (draft.name.trim().length > 160) return "Campaign name must be 160 characters or fewer.";
  if (!draft.targetMarket.trim()) return "Market or target audience is required.";
  if (!campaignStatusOptions.includes(draft.status)) return "Select a valid campaign status.";
  if (!users.some((user) => user.id === draft.ownerId)) return "Select a valid campaign owner.";
  const participantIds = [
    ...draft.callerIds, ...draft.followUpAssigneeIds,
    ...draft.localSalesRepresentativeIds, ...draft.productSmeParticipantIds,
  ];
  if (participantIds.some((id) => !users.some((user) => user.id === id))) {
    return "One or more campaign participants are invalid.";
  }
  if (draft.startDate && draft.endDate && draft.endDate < draft.startDate) {
    return "End date cannot be before the start date.";
  }
  if (draft.productSme.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.productSme.email)) {
    return "Enter a valid Product SME email address.";
  }
  return "";
}

export function applyCampaignEdit(campaign: Campaign, draft: CampaignEditDraft): Campaign {
  const productSme = Object.entries(draft.productSme)
    .some(([key, value]) => key !== "preferredContactMethod" && String(value).trim())
    ? { ...draft.productSme, name: draft.productSme.name.trim(), title: draft.productSme.title.trim(),
        phone: draft.productSme.phone.trim(), email: draft.productSme.email.trim(),
        availability: draft.productSme.availability.trim(), notes: draft.productSme.notes.trim() }
    : undefined;
  const description = draft.description.trim();
  const objective = draft.objective.trim();
  return {
    ...campaign,
    name: draft.name.trim(),
    description,
    summary: description || objective,
    goal: objective,
    division: draft.division,
    productFocus: draft.productFocus.trim(),
    targetCustomer: draft.targetCustomer.trim(),
    targetMarket: draft.targetMarket.trim(),
    expectedStartDate: draft.startDate,
    endDate: draft.endDate || undefined,
    status: draft.status,
    ownerId: draft.ownerId,
    script: draft.instructions.split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
    launchNotes: draft.launchNotes.trim(),
    productSme,
  };
}

export function participantsForCampaignEdit(
  campaignId: string,
  existing: CampaignParticipant[],
  draft: CampaignEditDraft,
) {
  const requested: [string, ParticipationType][] = [
    [draft.ownerId, "Owner"],
    ...draft.callerIds.map((id) => [id, "Caller"] as [string, ParticipationType]),
    ...draft.followUpAssigneeIds.map((id) => [id, "Follow-up Assignee"] as [string, ParticipationType]),
    ...draft.localSalesRepresentativeIds.map((id) => [id, "Local Sales Representative"] as [string, ParticipationType]),
    ...draft.productSmeParticipantIds.map((id) => [id, "Product SME"] as [string, ParticipationType]),
  ];
  const unique = [...new Map(requested.map((item) => [`${item[0]}|${item[1]}`, item])).values()];
  return unique.map(([userId, participationType]): CampaignParticipant => {
    const current = existing.find((item) =>
      item.campaignId === campaignId && item.userId === userId && item.participationType === participationType
    );
    return {
      id: current?.id ?? stableId("participant", `${campaignId}|${userId}|${participationType}`),
      campaignId,
      userId,
      participationType,
      canReceiveSqls: participationType === "Owner" || participationType === "Local Sales Representative",
      canReceiveTasks: participationType !== "Caller",
      canAssignAccounts: participationType === "Owner",
      canAssignContacts: participationType === "Owner",
      includedInCallerLeaderboard: participationType === "Caller",
      active: true,
    };
  });
}
