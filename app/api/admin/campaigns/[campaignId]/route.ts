import { headers } from "next/headers";
import { getChatGPTUser } from "../../../../chatgpt-auth";
import {
  applyCampaignEdit, participantsForCampaignEdit, validateCampaignEdit,
  type CampaignEditDraft,
} from "../../../../lib/campaignEditing";
import type { Campaign, CampaignParticipant, CampaignStatus } from "../../../../lib/campaignTypes";
import { campaignReadinessFromCounts } from "../../../../lib/workflow";
import { productionData } from "../../../../lib/sampleData";
import { runtimeConfigFromHeaders } from "../../../../lib/runtimeConfig";

export const dynamic = "force-dynamic";

type AuthorizedUser = { id: string; name: string; email: string };
type DbCampaign = {
  id: string; name: string; description: string; division: Campaign["division"]; objective: string;
  product_focus: string; target_customer: string; target_market: string; status: CampaignStatus;
  expected_start_date: string | null; start_date: string | null; end_date: string | null; owner_id: string;
  instructions: string; launch_notes: string; locked: number; created_by: string; created_at: string;
  product_sme_name: string | null; product_sme_title: string | null; product_sme_phone: string | null;
  product_sme_email: string | null; product_sme_availability: string | null;
  product_sme_preferred_contact_method: string | null; product_sme_notes: string | null;
};
type DbParticipant = {
  id: string; campaign_id: string; user_id: string; participation_type: CampaignParticipant["participationType"];
  can_receive_sqls: number; can_receive_tasks: number; can_assign_accounts: number;
  can_assign_contacts: number; included_in_caller_leaderboard: number; active: number;
};

export async function PUT(
  request: Request,
  context: { params: Promise<{ campaignId: string }> | { campaignId: string } },
) {
  const authorization = await authorize();
  if (authorization instanceof Response) return authorization;
  const { campaignId } = await context.params;
  if (!campaignId) return Response.json({ error: "Campaign ID is required." }, { status: 400 });

  let draft: CampaignEditDraft;
  try { draft = await request.json() as CampaignEditDraft; }
  catch { return Response.json({ error: "The campaign update is not valid JSON." }, { status: 400 }); }
  const validationError = validateCampaignEdit(draft, productionData.users);
  if (validationError) return Response.json({ error: validationError }, { status: 400 });

  const { env } = await import("cloudflare:workers");
  if (!env.DB) return Response.json({ error: "Campaign storage is not configured." }, { status: 503 });
  const d1 = env.DB;
  const row = await d1.prepare(`SELECT
    id,name,description,division,objective,product_focus,target_customer,target_market,status,
    expected_start_date,start_date,end_date,owner_id,instructions,launch_notes,locked,created_by,created_at,
    product_sme_name,product_sme_title,product_sme_phone,product_sme_email,product_sme_availability,
    product_sme_preferred_contact_method,product_sme_notes
    FROM campaigns WHERE id = ?`).bind(campaignId).first<DbCampaign>();
  const baseCampaign = productionData.campaigns.find((campaign) => campaign.id === campaignId);
  if (!row && !baseCampaign) return Response.json({ error: "Campaign not found." }, { status: 404 });

  const [participantResult, contactCountRow, accountResult] = await Promise.all([
    d1.prepare(`SELECT id,campaign_id,user_id,participation_type,can_receive_sqls,can_receive_tasks,
      can_assign_accounts,can_assign_contacts,included_in_caller_leaderboard,active
      FROM campaign_participants WHERE campaign_id = ?`).bind(campaignId).all<DbParticipant>(),
    d1.prepare("SELECT count(*) AS count FROM campaign_contacts WHERE campaign_id = ?")
      .bind(campaignId).first<{ count: number }>(),
    d1.prepare("SELECT account_id FROM campaign_accounts WHERE campaign_id = ?")
      .bind(campaignId).all<{ account_id: string }>(),
  ]);
  const storedParticipants = participantResult.results.map(mapParticipant);
  const existingParticipants = storedParticipants.length ? storedParticipants
    : productionData.participants.filter((participant) => participant.campaignId === campaignId);
  const storedAccountIds = accountResult.results.map((item) => item.account_id);
  const accountIds = storedAccountIds.length ? storedAccountIds : baseCampaign?.accountIds ?? [];
  const storedContactCount = Number(contactCountRow?.count ?? 0);
  const contactCount = storedContactCount || (baseCampaign
    ? productionData.contacts.filter((contact) =>
        baseCampaign.contactIds?.includes(contact.id) || baseCampaign.accountIds.includes(contact.accountId)
      ).length
    : 0);
  const current = row ? mapCampaign(row, accountIds, contactCount) : { ...baseCampaign! };
  const updated = applyCampaignEdit(current, draft);
  const nextParticipants = participantsForCampaignEdit(campaignId, existingParticipants, draft);
  const readiness = campaignReadinessFromCounts(
    updated,
    nextParticipants.filter((item) => item.participationType === "Caller" && item.active).length,
    contactCount,
  );
  updated.locked = !readiness.ready;

  const now = new Date().toISOString();
  const campaignStatement = row
    ? d1.prepare(`UPDATE campaigns SET
        name=?,description=?,division=?,objective=?,product_focus=?,target_customer=?,target_market=?,
        status=?,expected_start_date=?,end_date=?,owner_id=?,instructions=?,launch_notes=?,locked=?,
        status_changed_by=?,status_changed_at=?,product_sme_name=?,product_sme_title=?,product_sme_phone=?,
        product_sme_email=?,product_sme_availability=?,product_sme_preferred_contact_method=?,
        product_sme_notes=?,updated_at=? WHERE id=?`).bind(
        updated.name, updated.description ?? "", updated.division ?? "Other", updated.goal,
        updated.productFocus ?? "", updated.targetCustomer ?? "", updated.targetMarket, updated.status,
        updated.expectedStartDate || null, updated.endDate || null, updated.ownerId,
        updated.script.join("\n"), updated.launchNotes, updated.locked ? 1 : 0,
        authorization.id, now, updated.productSme?.name || null, updated.productSme?.title || null,
        updated.productSme?.phone || null, updated.productSme?.email || null,
        updated.productSme?.availability || null, updated.productSme?.preferredContactMethod || null,
        updated.productSme?.notes || null, now, campaignId,
      )
    : d1.prepare(`INSERT INTO campaigns
        (id,name,description,division,objective,product_focus,target_customer,target_market,status,
        expected_start_date,start_date,end_date,owner_id,instructions,launch_notes,locked,created_by,
        status_changed_by,status_changed_at,product_sme_name,product_sme_title,product_sme_phone,
        product_sme_email,product_sme_availability,product_sme_preferred_contact_method,
        product_sme_notes,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(
        campaignId, updated.name, updated.description ?? "", updated.division ?? "Other", updated.goal,
        updated.productFocus ?? "", updated.targetCustomer ?? "", updated.targetMarket, updated.status,
        updated.expectedStartDate || null, updated.startDate || null, updated.endDate || null,
        updated.ownerId, updated.script.join("\n"), updated.launchNotes, updated.locked ? 1 : 0,
        authorization.id, authorization.id, now, updated.productSme?.name || null,
        updated.productSme?.title || null, updated.productSme?.phone || null,
        updated.productSme?.email || null, updated.productSme?.availability || null,
        updated.productSme?.preferredContactMethod || null, updated.productSme?.notes || null, now, now,
      );
  const statements: D1PreparedStatement[] = [
    campaignStatement,
    d1.prepare("UPDATE campaign_participants SET active = 0, updated_at = ? WHERE campaign_id = ?")
      .bind(now, campaignId),
  ];
  for (const participant of nextParticipants) {
    statements.push(d1.prepare(`INSERT INTO campaign_participants
      (id,campaign_id,user_id,participation_type,can_receive_sqls,can_receive_tasks,can_assign_accounts,
      can_assign_contacts,included_in_caller_leaderboard,active,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET user_id=excluded.user_id,participation_type=excluded.participation_type,
      can_receive_sqls=excluded.can_receive_sqls,can_receive_tasks=excluded.can_receive_tasks,
      can_assign_accounts=excluded.can_assign_accounts,can_assign_contacts=excluded.can_assign_contacts,
      included_in_caller_leaderboard=excluded.included_in_caller_leaderboard,active=1,updated_at=excluded.updated_at`)
      .bind(
        participant.id, campaignId, participant.userId, participant.participationType,
        participant.canReceiveSqls ? 1 : 0, participant.canReceiveTasks ? 1 : 0,
        participant.canAssignAccounts ? 1 : 0, participant.canAssignContacts ? 1 : 0,
        participant.includedInCallerLeaderboard ? 1 : 0, 1, now, now,
      ));
  }
  if ((row?.status ?? baseCampaign?.status) !== updated.status) {
    statements.push(d1.prepare(`INSERT INTO campaign_status_history
      (id,campaign_id,previous_status,new_status,changed_by,created_at) VALUES (?,?,?,?,?,?)`)
      .bind(`status-${crypto.randomUUID()}`, campaignId, row?.status ?? baseCampaign?.status ?? null, updated.status, authorization.id, now));
  }
  try { await d1.batch(statements); }
  catch (cause) {
    console.error("Campaign update failed", cause);
    return Response.json({ error: "Campaign changes could not be saved." }, { status: 500 });
  }
  return Response.json({ campaign: updated, participants: nextParticipants, readiness });
}

async function authorize(): Promise<AuthorizedUser | Response> {
  const config = runtimeConfigFromHeaders(await headers());
  if (config.mode !== "production" || !config.externalWritesEnabled) {
    return Response.json({ error: "Campaign editing is unavailable in Review Mode." }, { status: 403 });
  }
  const authUser = await getChatGPTUser();
  if (!authUser) return Response.json({ error: "Sign in is required." }, { status: 401 });
  const currentUser = productionData.users.find((user) =>
    user.email.toLowerCase() === authUser.email.toLowerCase() ||
    user.name.toLowerCase() === authUser.displayName.toLowerCase()
  );
  if (!currentUser || currentUser.role !== "System Admin") {
    return Response.json({ error: "Only System Admin users can edit campaigns." }, { status: 403 });
  }
  return currentUser;
}

function mapParticipant(row: DbParticipant): CampaignParticipant {
  return {
    id: row.id, campaignId: row.campaign_id, userId: row.user_id, participationType: row.participation_type,
    canReceiveSqls: Boolean(row.can_receive_sqls), canReceiveTasks: Boolean(row.can_receive_tasks),
    canAssignAccounts: Boolean(row.can_assign_accounts), canAssignContacts: Boolean(row.can_assign_contacts),
    includedInCallerLeaderboard: Boolean(row.included_in_caller_leaderboard), active: Boolean(row.active),
  };
}

function mapCampaign(row: DbCampaign, accountIds: string[], contactCount: number): Campaign {
  const productSme = [
    row.product_sme_name, row.product_sme_title, row.product_sme_phone, row.product_sme_email,
    row.product_sme_availability, row.product_sme_notes,
  ].some(Boolean) ? {
    name: row.product_sme_name ?? "", title: row.product_sme_title ?? "",
    phone: row.product_sme_phone ?? "", email: row.product_sme_email ?? "",
    availability: row.product_sme_availability ?? "",
    preferredContactMethod: (row.product_sme_preferred_contact_method ?? "Email") as "Email" | "Phone" | "Teams",
    notes: row.product_sme_notes ?? "",
  } : undefined;
  return {
    id: row.id, name: row.name, description: row.description, summary: row.description || row.objective,
    division: row.division, goal: row.objective, productFocus: row.product_focus,
    targetCustomer: row.target_customer, targetMarket: row.target_market, status: row.status,
    expectedStartDate: row.expected_start_date ?? "", startDate: row.start_date ?? undefined,
    endDate: row.end_date ?? undefined, ownerId: row.owner_id, launchNotes: row.launch_notes,
    locked: Boolean(row.locked), accountIds, contactCount, script: row.instructions.split(/\r?\n/).filter(Boolean),
    keyQuestions: [], qualificationCriteria: [], handoffInstructions: [], productSme,
    createdBy: row.created_by, createdAt: row.created_at,
  };
}
