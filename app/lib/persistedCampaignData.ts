import type {
  Account, Campaign, CampaignContactState, CampaignData, CampaignParticipant,
  CampaignStatus, Contact, ParticipationType,
} from "./campaignTypes";
import { campaignReadinessFromCounts } from "./workflow";

type CampaignRow = {
  id: string; name: string; description: string; division: string; objective: string;
  product_focus: string; target_customer: string; target_market: string; status: string; expected_start_date: string | null;
  end_date: string | null; start_date: string | null; owner_id: string; instructions: string;
  launch_notes: string; locked: number; created_by: string; created_at: string;
  product_sme_name: string | null; product_sme_title: string | null; product_sme_phone: string | null;
  product_sme_email: string | null; product_sme_availability: string | null;
  product_sme_preferred_contact_method: string | null; product_sme_notes: string | null;
};
type AccountRow = {
  id: string; name: string; owner_id: string; website: string | null; billing_city: string | null;
  billing_province: string | null; billing_country: string | null; created_by: string;
  created_at: string; updated_at: string;
};
type ContactRow = {
  id: string; account_id: string; first_name: string; last_name: string; job_title: string | null;
  email: string; office_phone: string | null; office_extension: string | null; direct_phone: string | null;
  mobile_phone: string | null; mailing_city: string | null; mailing_province: string | null;
  mailing_country: string | null; owner_id: string; created_by: string; created_at: string; updated_at: string;
};
type MembershipRow = { campaign_id: string; account_id?: string; contact_id?: string; status?: string; callback_required?: number; updated_at?: string };
type ParticipantRow = {
  id: string; campaign_id: string; user_id: string; participation_type: string;
  can_receive_sqls: number; can_receive_tasks: number; can_assign_accounts: number;
  can_assign_contacts: number; included_in_caller_leaderboard: number; active: number;
};

export async function withPersistedCampaigns(base: CampaignData): Promise<CampaignData> {
  const { env } = await import("cloudflare:workers");
  const d1 = env.DB;
  if (!d1) return base;
  try {
    const [campaignResult, accountMembershipResult, contactMembershipResult, participantResult] = await Promise.all([
      d1.prepare("SELECT id,name,description,division,objective,product_focus,target_customer,target_market,status,expected_start_date,end_date,start_date,owner_id,instructions,launch_notes,locked,created_by,created_at,product_sme_name,product_sme_title,product_sme_phone,product_sme_email,product_sme_availability,product_sme_preferred_contact_method,product_sme_notes FROM campaigns WHERE created_by <> 'system'").all<CampaignRow>(),
      d1.prepare("SELECT campaign_id,account_id FROM campaign_accounts").all<MembershipRow>(),
      d1.prepare("SELECT campaign_id,contact_id,status,callback_required,updated_at FROM campaign_contacts").all<MembershipRow>(),
      d1.prepare("SELECT id,campaign_id,user_id,participation_type,can_receive_sqls,can_receive_tasks,can_assign_accounts,can_assign_contacts,included_in_caller_leaderboard,active FROM campaign_participants").all<ParticipantRow>(),
    ]);
    if (!campaignResult.results.length) return base;
    const persistedIds = new Set(campaignResult.results.map((row) => row.id));
    const accountIds = new Set(accountMembershipResult.results.filter((row) => persistedIds.has(row.campaign_id)).map((row) => row.account_id!).filter(Boolean));
    const contactIds = new Set(contactMembershipResult.results.filter((row) => persistedIds.has(row.campaign_id)).map((row) => row.contact_id!).filter(Boolean));
    const accountRows = accountIds.size ? await placeholdersQuery<AccountRow>(d1, "SELECT id,name,owner_id,website,billing_city,billing_province,billing_country,created_by,created_at,updated_at FROM accounts WHERE id IN", [...accountIds]) : [];
    const contactRows = contactIds.size ? await placeholdersQuery<ContactRow>(d1, "SELECT id,account_id,first_name,last_name,job_title,email,office_phone,office_extension,direct_phone,mobile_phone,mailing_city,mailing_province,mailing_country,owner_id,created_by,created_at,updated_at FROM contacts WHERE id IN", [...contactIds]) : [];

    const participants = participantResult.results.filter((row) => persistedIds.has(row.campaign_id)).map(mapParticipant);
    const campaigns = campaignResult.results.map((row): Campaign => {
      const memberships = accountMembershipResult.results.filter((item) => item.campaign_id === row.id);
      const contactMemberships = contactMembershipResult.results.filter((item) => item.campaign_id === row.id);
      const baseCampaign = base.campaigns.find((campaign) => campaign.id === row.id);
      const accountMembershipIds = memberships.map((item) => item.account_id!).filter(Boolean);
      const contactMembershipIds = contactMemberships.map((item) => item.contact_id!).filter(Boolean);
      const campaignAccountIds = accountMembershipIds.length ? accountMembershipIds : baseCampaign?.accountIds ?? [];
      const campaignContactIds = contactMembershipIds.length ? contactMembershipIds : baseCampaign?.contactIds;
      const availableContactCount = contactMemberships.length || (baseCampaign
        ? base.contacts.filter((contact) =>
            baseCampaign.contactIds?.includes(contact.id) || baseCampaign.accountIds.includes(contact.accountId)
          ).length
        : 0);
      const productSme = [
        row.product_sme_name, row.product_sme_title, row.product_sme_phone, row.product_sme_email,
        row.product_sme_availability, row.product_sme_notes,
      ].some(Boolean) ? {
        name: row.product_sme_name ?? "", title: row.product_sme_title ?? "",
        phone: row.product_sme_phone ?? "", email: row.product_sme_email ?? "",
        availability: row.product_sme_availability ?? "",
        preferredContactMethod: (["Email", "Phone", "Teams"].includes(row.product_sme_preferred_contact_method ?? "")
          ? row.product_sme_preferred_contact_method : "Email") as "Email" | "Phone" | "Teams",
        notes: row.product_sme_notes ?? "",
      } : undefined;
      const campaign: Campaign = {
        id: row.id, name: row.name, description: row.description, division: row.division as Campaign["division"],
        goal: row.objective, productFocus: row.product_focus, targetCustomer: row.target_customer,
        targetMarket: row.target_market, status: row.status as CampaignStatus,
        expectedStartDate: row.expected_start_date ?? "", endDate: row.end_date ?? undefined,
        startDate: row.start_date ?? undefined, ownerId: row.owner_id, launchNotes: row.launch_notes,
        locked: Boolean(row.locked), accountIds: campaignAccountIds,
        contactIds: campaignContactIds,
        accountCount: campaignAccountIds.length, contactCount: availableContactCount,
        summary: row.description || row.objective,
        script: row.instructions.split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
        keyQuestions: [], qualificationCriteria: [], handoffInstructions: [],
        productSme, createdBy: row.created_by, createdAt: row.created_at,
      };
      campaign.locked = !campaignReadinessFromCounts(
        campaign,
        participants.filter((item) => item.campaignId === campaign.id && item.participationType === "Caller" && item.active).length,
        availableContactCount,
      ).ready;
      return campaign;
    });
    const accounts = accountRows.map(mapAccount);
    const contacts = contactRows.map(mapContact);
    const campaignContactStates = contactMembershipResult.results.filter((row) => persistedIds.has(row.campaign_id)).map((row): CampaignContactState => ({
      id: `persisted-${row.campaign_id}-${row.contact_id}`, campaignId: row.campaign_id, contactId: row.contact_id!,
      campaignOutcome: (row.status || "Not Called") as CampaignContactState["campaignOutcome"],
      callbackRequired: Boolean(row.callback_required), updatedAt: row.updated_at || new Date(0).toISOString(),
    }));
    return {
      ...base,
      campaigns: mergeById(campaigns, base.campaigns),
      accounts: mergeById(accounts, base.accounts),
      contacts: mergeById(contacts, base.contacts),
      participants: [...participants, ...base.participants.filter((item) => !persistedIds.has(item.campaignId))],
      campaignContactStates: mergeById(campaignContactStates, base.campaignContactStates),
    };
  } catch (error) {
    console.error("Persisted campaign data could not be loaded", error);
    return base;
  }
}

async function placeholdersQuery<T>(d1: D1Database, sql: string, ids: string[]) {
  const results: T[] = [];
  for (let index = 0; index < ids.length; index += 90) {
    const chunk = ids.slice(index, index + 90);
    results.push(...(await d1.prepare(`${sql} (${chunk.map(() => "?").join(",")})`).bind(...chunk).all<T>()).results);
  }
  return results;
}
function mergeById<T extends { id: string }>(primary: T[], secondary: T[]) {
  const ids = new Set(primary.map((item) => item.id));
  return [...primary, ...secondary.filter((item) => !ids.has(item.id))];
}
function mapAccount(row: AccountRow): Account {
  return {
    id: row.id, name: row.name, ownerId: row.owner_id, accountType: "", industry: "",
    website: row.website ?? undefined, billingStreet: "", billingCity: row.billing_city ?? "",
    billingProvince: row.billing_province ?? "", billingPostalCode: "", billingCountry: row.billing_country ?? "",
    shippingStreet: "", shippingCity: row.billing_city ?? "", shippingProvince: row.billing_province ?? "",
    shippingPostalCode: "", shippingCountry: row.billing_country ?? "", description: "CSV campaign import",
    accountSource: "CSV Import", createdBy: row.created_by, createdAt: row.created_at, updatedAt: row.updated_at,
    salesforceSyncStatus: "Local Only", status: "Not started", history: [],
  };
}
function mapContact(row: ContactRow): Contact {
  return {
    id: row.id, accountId: row.account_id, firstName: row.first_name, lastName: row.last_name,
    title: row.job_title ?? "", email: row.email, officePhone: row.office_phone ?? undefined,
    officeExtension: row.office_extension ?? undefined, directPhone: row.direct_phone ?? undefined,
    mobilePhone: row.mobile_phone ?? undefined, mailingStreet: "", mailingCity: row.mailing_city ?? "",
    mailingProvince: row.mailing_province ?? "", mailingPostalCode: "", mailingCountry: row.mailing_country ?? "",
    ownerId: row.owner_id, leadSource: "CSV Import", description: "CSV campaign import", doNotCall: false,
    emailOptOut: false, status: "New", contactSource: "CSV Import", createdBy: row.created_by,
    createdAt: row.created_at, updatedAt: row.updated_at, salesforceSyncStatus: "Local Only",
  };
}
function mapParticipant(row: ParticipantRow): CampaignParticipant {
  return {
    id: row.id, campaignId: row.campaign_id, userId: row.user_id,
    participationType: row.participation_type as ParticipationType,
    canReceiveSqls: Boolean(row.can_receive_sqls), canReceiveTasks: Boolean(row.can_receive_tasks),
    canAssignAccounts: Boolean(row.can_assign_accounts), canAssignContacts: Boolean(row.can_assign_contacts),
    includedInCallerLeaderboard: Boolean(row.included_in_caller_leaderboard), active: Boolean(row.active),
  };
}
