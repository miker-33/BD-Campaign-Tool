import { getChatGPTUser } from "../../../../chatgpt-auth";
import {
  CSV_COLUMNS, analyzeImportRows, contactIdentity, hasContactData, normalize,
  type CampaignImportPayload, type CampaignImportResult, type CsvColumn, type ImportRow,
} from "../../../../lib/campaignImport";
import type { Account, Campaign, CampaignParticipant, Contact, ParticipationType } from "../../../../lib/campaignTypes";
import { productionData } from "../../../../lib/sampleData";
import { runtimeConfigFromHeaders } from "../../../../lib/runtimeConfig";
import { headers } from "next/headers";

export const dynamic = "force-dynamic";

type DbAccount = {
  id: string; name: string; website: string | null; billing_city: string | null;
  billing_province: string | null; billing_country: string | null;
};
type DbContact = {
  id: string; account_id: string; first_name: string; last_name: string; job_title: string | null;
  email: string; office_phone: string | null; office_extension: string | null;
  direct_phone: string | null; mobile_phone: string | null; mailing_city: string | null;
  mailing_province: string | null; mailing_country: string | null;
};

export async function POST(request: Request) {
  const requestHeaders = await headers();
  const config = runtimeConfigFromHeaders(requestHeaders);
  if (config.mode !== "production" || !config.externalWritesEnabled) {
    return Response.json({ error: "Campaign creation is unavailable in Review Mode." }, { status: 403 });
  }

  const authUser = await getChatGPTUser();
  if (!authUser) return Response.json({ error: "Sign in is required." }, { status: 401 });
  const currentUser = productionData.users.find((user) =>
    user.email.toLowerCase() === authUser.email.toLowerCase() ||
    user.name.toLowerCase() === authUser.displayName.toLowerCase()
  );
  if (!currentUser || currentUser.role !== "System Admin") {
    return Response.json({ error: "Only System Admin users can create campaigns or import CSV files." }, { status: 403 });
  }

  let payload: CampaignImportPayload;
  try { payload = await request.json() as CampaignImportPayload; }
  catch { return Response.json({ error: "The campaign setup request is not valid JSON." }, { status: 400 }); }

  const inputError = validatePayload(payload, productionData.users.map((user) => user.id));
  if (inputError) return Response.json({ error: inputError }, { status: 400 });
  const sanitizedRows = payload.rows.map((row, index): ImportRow => {
    const values = Object.fromEntries(CSV_COLUMNS.map((column) => [column, typeof row?.[column] === "string" ? row[column].slice(0, 1000).trim() : ""])) as Record<CsvColumn, string>;
    return {
      ...values,
      sourceRow: Number.isInteger(row?.sourceRow) ? row.sourceRow : index + 2,
      excluded: Boolean(row?.excluded),
      issues: [],
    };
  });
  const analysis = analyzeImportRows(sanitizedRows);
  if (analysis.summary.blockedRows) {
    return Response.json({ error: "Fix or exclude every row with a critical error before importing.", summary: analysis.summary }, { status: 400 });
  }

  const now = new Date().toISOString();
  const campaignId = crypto.randomUUID();
  const importId = crypto.randomUUID();
  const { env } = await import("cloudflare:workers");
  const d1 = env.DB;
  if (!d1) return Response.json({ error: "Campaign storage is not configured." }, { status: 503 });

  const existingAccounts = await d1.prepare("SELECT id, name, website, billing_city, billing_province, billing_country FROM accounts").all<DbAccount>();
  const existingContacts = await d1.prepare("SELECT id, account_id, first_name, last_name, job_title, email, office_phone, office_extension, direct_phone, mobile_phone, mailing_city, mailing_province, mailing_country FROM contacts").all<DbContact>();
  const accountByName = new Map(existingAccounts.results.map((account) => [normalize(account.name), account]));
  const accountRows = groupAccounts(analysis.rows.filter((row) => !row.excluded));
  const accountIds = new Map<string, string>();
  const returnedAccounts: Account[] = [];
  const statements: D1PreparedStatement[] = [];

  statements.push(d1.prepare(`INSERT INTO campaigns
    (id,name,description,division,objective,product_focus,target_customer,target_market,status,expected_start_date,end_date,owner_id,instructions,launch_notes,locked,created_by,status_changed_by,status_changed_at,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(
    campaignId, payload.details.name.trim(), payload.details.description.trim(), payload.details.division,
    payload.details.objective.trim(), payload.details.productFocus.trim(), payload.details.targetCustomer.trim(),
    payload.details.targetCustomer.trim(), "Draft", payload.details.startDate || null,
    payload.details.endDate || null, payload.details.ownerId, payload.details.instructions.trim(),
    "Draft campaign; approval is required before activation.",
    1, currentUser.id, currentUser.id, now, now, now,
  ));
  statements.push(d1.prepare("INSERT INTO campaign_status_history (id,campaign_id,previous_status,new_status,changed_by,created_at) VALUES (?,?,?,?,?,?)")
    .bind(crypto.randomUUID(), campaignId, null, "Draft", currentUser.id, now));
  if (payload.requestedStatus === "Pending Approval") {
    statements.push(d1.prepare("UPDATE campaigns SET status = ?, launch_notes = ?, status_changed_by = ?, status_changed_at = ?, updated_at = ? WHERE id = ?")
      .bind("Pending Approval", "Submitted for approval.", currentUser.id, now, now, campaignId));
    statements.push(d1.prepare("INSERT INTO campaign_status_history (id,campaign_id,previous_status,new_status,changed_by,created_at) VALUES (?,?,?,?,?,?)")
      .bind(crypto.randomUUID(), campaignId, "Draft", "Pending Approval", currentUser.id, now));
  }

  for (const [accountKey, row] of accountRows) {
    const existing = accountByName.get(accountKey);
    const accountId = existing?.id ?? crypto.randomUUID();
    accountIds.set(accountKey, accountId);
    if (!existing) {
      statements.push(d1.prepare(`INSERT INTO accounts
        (id,name,owner_id,website,billing_city,billing_province,billing_country,shipping_city,shipping_province,shipping_country,description,account_source,created_by,salesforce_sync_status,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(
        accountId, row.account_name.trim(), payload.details.ownerId, row.website || null, row.city || null,
        row.province_state || null, row.country || null, row.city || null, row.province_state || null,
        row.country || null, `Imported for ${payload.details.name.trim()}`, "CSV Import", currentUser.id,
        "Local Only", now, now,
      ));
    }
    statements.push(d1.prepare("INSERT INTO campaign_accounts (id,campaign_id,account_id,status,created_at,updated_at) VALUES (?,?,?,?,?,?)")
      .bind(crypto.randomUUID(), campaignId, accountId, "Not started", now, now));
    returnedAccounts.push(accountFromImport(accountId, row, existing, payload.details.ownerId, currentUser.id, now));
  }

  const existingContactByKey = new Map<string, DbContact>();
  for (const contact of existingContacts.results) {
    const importedShape = {
      first_name: contact.first_name, last_name: contact.last_name, email: contact.email,
      direct_phone: contact.direct_phone ?? "", mobile_phone: contact.mobile_phone ?? "",
      office_phone: contact.office_phone ?? "",
    };
    const key = contactIdentity({ ...blankCsvRow(), ...importedShape });
    if (key) existingContactByKey.set(`${contact.account_id}|${key}`, contact);
  }

  const contactIds = new Map<string, string>();
  const returnedContacts: Contact[] = [];
  for (const [combinedKey, row] of groupContacts(analysis.rows.filter((item) => !item.excluded))) {
    const accountKey = normalize(row.account_name);
    const accountId = accountIds.get(accountKey)!;
    const identity = combinedKey.slice(accountKey.length + 1);
    const existing = existingContactByKey.get(`${accountId}|${identity}`);
    const contactId = existing?.id ?? crypto.randomUUID();
    contactIds.set(combinedKey, contactId);
    if (!existing) {
      statements.push(d1.prepare(`INSERT INTO contacts
        (id,account_id,first_name,last_name,job_title,email,office_phone,office_extension,direct_phone,mobile_phone,mailing_city,mailing_province,mailing_country,owner_id,lead_source,description,do_not_call,email_opt_out,contact_status,contact_source,created_by,salesforce_sync_status,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(
        contactId, accountId, row.first_name, row.last_name, row.job_title || null, row.email,
        row.office_phone || null, row.extension || null, row.direct_phone || null, row.mobile_phone || null,
        row.city || null, row.province_state || null, row.country || null, payload.details.ownerId,
        "CSV Import", `Imported for ${payload.details.name.trim()}`, 0, 0, "New", "CSV Import",
        currentUser.id, "Local Only", now, now,
      ));
    }
    statements.push(d1.prepare("INSERT INTO campaign_contacts (id,campaign_id,contact_id,status,callback_required,created_at,updated_at) VALUES (?,?,?,?,?,?,?)")
      .bind(crypto.randomUUID(), campaignId, contactId, "Not Started", 0, now, now));
    returnedContacts.push(contactFromImport(contactId, accountId, row, existing, payload.details.ownerId, currentUser.id, now));
  }

  const participants = buildParticipants(campaignId, payload.details.ownerId, payload.team);
  for (const participant of participants) {
    statements.push(d1.prepare(`INSERT INTO campaign_participants
      (id,campaign_id,user_id,participation_type,can_receive_sqls,can_receive_tasks,can_assign_accounts,can_assign_contacts,included_in_caller_leaderboard,active,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).bind(
      participant.id, participant.campaignId, participant.userId, participant.participationType,
      participant.canReceiveSqls ? 1 : 0, participant.canReceiveTasks ? 1 : 0,
      participant.canAssignAccounts ? 1 : 0, participant.canAssignContacts ? 1 : 0,
      participant.includedInCallerLeaderboard ? 1 : 0, 1, now, now,
    ));
  }

  statements.push(d1.prepare(`INSERT INTO campaign_imports
    (id,campaign_id,source_file_name,source_row_count,imported_row_count,excluded_row_count,warning_count,duplicate_account_count,duplicate_contact_count,imported_by,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`).bind(
    importId, campaignId, payload.sourceFileName, analysis.summary.totalRows,
    analysis.summary.totalRows - analysis.summary.excludedRows, analysis.summary.excludedRows,
    analysis.summary.warnings, analysis.summary.duplicateAccountsMerged,
    analysis.summary.duplicateContactsMerged, currentUser.id, now,
  ));
  for (const row of analysis.rows) {
    const accountKey = normalize(row.account_name);
    const contactKey = contactIdentity(row);
    statements.push(d1.prepare(`INSERT INTO campaign_import_rows
      (id,import_id,source_row_number,account_id,contact_id,source_data,issues,excluded,created_at)
      VALUES (?,?,?,?,?,?,?,?,?)`).bind(
      crypto.randomUUID(), importId, row.sourceRow, accountIds.get(accountKey) ?? null,
      contactKey ? contactIds.get(`${accountKey}|${contactKey}`) ?? null : null,
      JSON.stringify(Object.fromEntries((Object.keys(blankCsvRow()) as CsvColumn[]).map((column) => [column, row[column]]))),
      JSON.stringify(row.issues), row.excluded ? 1 : 0, now,
    ));
  }

  try { await d1.batch(statements); }
  catch (error) {
    console.error("Campaign import failed", error);
    return Response.json({ error: "The campaign could not be saved. No import was completed." }, { status: 500 });
  }

  const campaign: Campaign = {
    id: campaignId, name: payload.details.name.trim(), description: payload.details.description.trim(),
    division: payload.details.division, goal: payload.details.objective.trim(),
    productFocus: payload.details.productFocus.trim(), targetCustomer: payload.details.targetCustomer.trim(),
    targetMarket: payload.details.targetCustomer.trim(), status: payload.requestedStatus,
    expectedStartDate: payload.details.startDate, endDate: payload.details.endDate || undefined,
    ownerId: payload.details.ownerId, launchNotes: payload.requestedStatus === "Draft"
      ? "Draft campaign; approval is required before activation." : "Submitted for approval.",
    locked: true, accountIds: [...accountIds.values()], contactIds: [...contactIds.values()], summary: payload.details.description.trim() || payload.details.objective.trim(),
    script: payload.details.instructions.split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
    keyQuestions: [], qualificationCriteria: [], handoffInstructions: [], createdBy: currentUser.id, createdAt: now,
  };
  const result: CampaignImportResult = { campaign, accounts: returnedAccounts, contacts: returnedContacts, participants, summary: analysis.summary };
  return Response.json(result, { status: 201 });
}

function validatePayload(payload: CampaignImportPayload, userIds: string[]) {
  if (!payload || !payload.details || !payload.team || !Array.isArray(payload.rows)) return "Campaign details, team and CSV rows are required.";
  if (!payload.details.name?.trim()) return "Campaign name is required.";
  if (payload.details.name.trim().length > 160) return "Campaign name must be 160 characters or fewer.";
  if (!["Mammoth", "Lynx", "Stallion", "Other"].includes(payload.details.division)) return "Select a valid company or division.";
  if (!userIds.includes(payload.details.ownerId)) return "Select a valid campaign owner.";
  for (const selection of [payload.team.callerIds, payload.team.localRepIds, payload.team.productSmeIds]) {
    if (!Array.isArray(selection) || selection.some((id) => !userIds.includes(id))) return "One or more campaign participants are invalid.";
  }
  if (payload.details.startDate && payload.details.endDate && payload.details.endDate < payload.details.startDate) return "End date cannot be before the start date.";
  if (!["Draft", "Pending Approval"].includes(payload.requestedStatus)) return "Initial status must be Draft or Pending Approval.";
  if (payload.rows.length > 1000) return "This version supports up to 1,000 CSV rows per import.";
  if (!payload.sourceFileName || payload.sourceFileName.length > 255) return "A valid source CSV file name is required.";
  return "";
}

function groupAccounts(rows: ImportRow[]) {
  const grouped = new Map<string, ImportRow>();
  for (const row of rows) {
    const key = normalize(row.account_name);
    const previous = grouped.get(key);
    grouped.set(key, previous ? mergeRows(previous, row) : row);
  }
  return grouped;
}

function groupContacts(rows: ImportRow[]) {
  const grouped = new Map<string, ImportRow>();
  for (const row of rows) {
    if (!hasContactData(row)) continue;
    const accountKey = normalize(row.account_name);
    const key = `${accountKey}|${contactIdentity(row)}`;
    const previous = grouped.get(key);
    grouped.set(key, previous ? mergeRows(previous, row) : row);
  }
  return grouped;
}

function mergeRows(primary: ImportRow, secondary: ImportRow): ImportRow {
  const merged = { ...primary };
  for (const column of Object.keys(blankCsvRow()) as CsvColumn[]) if (!merged[column] && secondary[column]) merged[column] = secondary[column];
  return merged;
}

function blankCsvRow(): Record<CsvColumn, string> {
  return {
    account_name: "", website: "", first_name: "", last_name: "", job_title: "", email: "",
    office_phone: "", extension: "", direct_phone: "", mobile_phone: "", city: "",
    province_state: "", country: "",
  };
}

function buildParticipants(campaignId: string, ownerId: string, team: CampaignImportPayload["team"]) {
  const specs: [string, ParticipationType][] = [
    [ownerId, "Owner"],
    ...team.callerIds.map((id) => [id, "Caller"] as [string, ParticipationType]),
    ...team.localRepIds.map((id) => [id, "Local Sales Representative"] as [string, ParticipationType]),
    ...team.productSmeIds.map((id) => [id, "Product SME"] as [string, ParticipationType]),
  ];
  const seen = new Set<string>();
  return specs.filter(([userId, type]) => {
    const key = `${userId}|${type}`;
    if (seen.has(key)) return false;
    seen.add(key); return true;
  }).map(([userId, type]): CampaignParticipant => ({
    id: crypto.randomUUID(), campaignId, userId, participationType: type,
    canReceiveSqls: type === "Owner" || type === "Local Sales Representative",
    canReceiveTasks: type !== "Caller", canAssignAccounts: type === "Owner",
    canAssignContacts: type === "Owner", includedInCallerLeaderboard: type === "Caller", active: true,
  }));
}

function accountFromImport(id: string, row: ImportRow, existing: DbAccount | undefined, ownerId: string, createdBy: string, now: string): Account {
  const city = row.city || existing?.billing_city || "", province = row.province_state || existing?.billing_province || "", country = row.country || existing?.billing_country || "";
  return {
    id, name: existing?.name ?? row.account_name, ownerId, accountType: "", industry: "",
    website: row.website || existing?.website || undefined, billingStreet: "", billingCity: city,
    billingProvince: province, billingPostalCode: "", billingCountry: country, shippingStreet: "",
    shippingCity: city, shippingProvince: province, shippingPostalCode: "", shippingCountry: country,
    description: "CSV campaign import", accountSource: "CSV Import", createdBy, createdAt: now, updatedAt: now,
    salesforceSyncStatus: "Local Only", status: "Not started", history: [`${now.slice(0, 10)} — Imported to campaign.`],
  };
}

function contactFromImport(id: string, accountId: string, row: ImportRow, existing: DbContact | undefined, ownerId: string, createdBy: string, now: string): Contact {
  return {
    id, accountId, firstName: existing?.first_name ?? row.first_name, lastName: existing?.last_name ?? row.last_name,
    title: existing?.job_title ?? row.job_title, email: existing?.email ?? row.email,
    officePhone: existing?.office_phone ?? (row.office_phone || undefined),
    officeExtension: existing?.office_extension ?? (row.extension || undefined),
    directPhone: existing?.direct_phone ?? (row.direct_phone || undefined),
    mobilePhone: existing?.mobile_phone ?? (row.mobile_phone || undefined),
    mailingStreet: "", mailingCity: existing?.mailing_city ?? row.city,
    mailingProvince: existing?.mailing_province ?? row.province_state, mailingPostalCode: "",
    mailingCountry: existing?.mailing_country ?? row.country, ownerId, leadSource: "CSV Import",
    description: "CSV campaign import", doNotCall: false, emailOptOut: false, status: "New",
    contactSource: "CSV Import", createdBy, createdAt: now, updatedAt: now, salesforceSyncStatus: "Local Only",
  };
}
