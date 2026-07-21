import { getChatGPTUser } from "../../../../chatgpt-auth";
import {
  CSV_COLUMNS, IMPORT_CHUNK_SIZE, MAX_IMPORT_FILE_BYTES, MAX_IMPORT_ROWS, analyzeImportRows,
  hasContactData, matchExistingAccount, normalize, normalizeAccountName, stableId,
  websiteDomain, type CampaignImportCheckPayload, type CampaignImportChunkPayload, type CampaignImportFinalizePayload,
  type CampaignImportPayload, type CampaignImportStartPayload, type CsvColumn, type ImportRow,
  type ImportStatus, type ImportSummary,
} from "../../../../lib/campaignImport";
import type { Campaign, CampaignParticipant, CampaignStatus, ParticipationType } from "../../../../lib/campaignTypes";
import { productionData } from "../../../../lib/sampleData";
import { runtimeConfigFromHeaders } from "../../../../lib/runtimeConfig";
import { headers } from "next/headers";

export const dynamic = "force-dynamic";

type AuthorizedUser = { id: string; name: string; email: string };
type DbImport = {
  id: string; campaign_id: string; status: ImportStatus; processed_row_count: number;
  source_row_count: number; requested_status: "Draft" | "Pending Approval";
};
type DbAccount = { id: string; name: string; website: string | null; normalized_name: string | null; website_domain: string | null };
type DbContact = {
  id: string; account_id: string; first_name: string; last_name: string; email: string;
  normalized_email: string | null; import_match_key: string | null;
  office_phone: string | null; direct_phone: string | null; mobile_phone: string | null;
};
type DbCampaign = {
  id: string; name: string; description: string; division: Campaign["division"]; objective: string;
  product_focus: string; target_customer: string; target_market: string; status: CampaignStatus;
  expected_start_date: string | null; end_date: string | null; owner_id: string;
  instructions: string; launch_notes: string; locked: number; created_by: string; created_at: string;
};

export async function POST(request: Request) {
  const authorization = await authorize();
  if (authorization instanceof Response) return authorization;
  let payload: CampaignImportPayload;
  try { payload = await request.json() as CampaignImportPayload; }
  catch { return Response.json({ error: "The campaign setup request is not valid JSON." }, { status: 400 }); }

  const { env } = await import("cloudflare:workers");
  if (!env.DB) return Response.json({ error: "Campaign storage is not configured." }, { status: 503 });
  if (payload.action === "start") return startImport(env.DB, payload, authorization);
  if (payload.action === "check") return checkExistingAccounts(env.DB, payload);
  if (payload.action === "chunk") return importChunk(env.DB, payload, authorization);
  if (payload.action === "finalize") return finalizeImport(env.DB, payload, authorization);
  return Response.json({ error: "Unknown import action." }, { status: 400 });
}

async function checkExistingAccounts(d1: D1Database, payload: CampaignImportCheckPayload) {
  if (!Array.isArray(payload.rows) || !payload.rows.length) return Response.json({ error: "A non-empty check batch is required." }, { status: 400 });
  if (payload.rows.length > IMPORT_CHUNK_SIZE) return Response.json({ error: `Check batches may contain at most ${IMPORT_CHUNK_SIZE} rows.` }, { status: 413 });
  const sanitized = payload.rows.map((row, index) => sanitizeRow(row, index));
  const analysis = analyzeImportRows(sanitized);
  const suppliedAccountKeys = new Map(sanitized.map((row) => [row.sourceRow, safeAccountKey(row)]));
  for (const row of analysis.rows) row.accountKey = suppliedAccountKeys.get(row.sourceRow) || row.accountKey;
  const candidates = await findAccountCandidates(d1, analysis.rows);
  const matchedAccountKeys = new Set<string>();
  for (const row of analysis.rows) {
    if (!row.accountKey || row.excluded || row.issues.some((issue) => issue.severity === "error")) continue;
    if (matchExistingAccount({ accountName: row.account_name, website: row.website }, candidates.map((candidate) => ({
      id: candidate.id, name: candidate.name, website: candidate.website || undefined,
      normalizedName: candidate.normalized_name || undefined, websiteDomain: candidate.website_domain || undefined,
    })))) matchedAccountKeys.add(row.accountKey);
  }
  return Response.json({ matchedAccountKeys: [...matchedAccountKeys] });
}

async function authorize(): Promise<AuthorizedUser | Response> {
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
  return currentUser;
}

async function startImport(d1: D1Database, payload: CampaignImportStartPayload, user: AuthorizedUser) {
  const error = validateStart(payload);
  if (error) return Response.json({ error }, { status: 400 });
  const existing = await d1.prepare("SELECT id,campaign_id,status,processed_row_count,source_row_count,requested_status FROM campaign_imports WHERE id = ?")
    .bind(payload.importId).first<DbImport>();
  if (existing) {
    if (existing.source_row_count !== payload.totalRows) return Response.json({ error: "This resume token belongs to a different CSV. Start a new import instead." }, { status: 409 });
    return Response.json({ importId: existing.id, campaignId: existing.campaign_id, status: existing.status, processedRows: existing.processed_row_count, resumed: true });
  }

  const now = new Date().toISOString();
  const campaignId = stableId("campaign", payload.importId);
  const participants = buildParticipants(campaignId, payload.details.ownerId, payload.team);
  const statements: D1PreparedStatement[] = [
    d1.prepare(`INSERT INTO campaigns
      (id,name,description,division,objective,product_focus,target_customer,target_market,status,expected_start_date,end_date,owner_id,instructions,launch_notes,locked,created_by,status_changed_by,status_changed_at,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(
      campaignId, payload.details.name.trim(), payload.details.description.trim(), payload.details.division,
      payload.details.objective.trim(), payload.details.productFocus.trim(), payload.details.targetCustomer.trim(),
      payload.details.targetCustomer.trim(), "Draft", payload.details.startDate || null, payload.details.endDate || null,
      payload.details.ownerId, payload.details.instructions.trim(), "Draft campaign; approval is required before activation.",
      1, user.id, user.id, now, now, now,
    ),
    d1.prepare("INSERT INTO campaign_status_history (id,campaign_id,previous_status,new_status,changed_by,created_at) VALUES (?,?,?,?,?,?)")
      .bind(stableId("status", `${campaignId}|Draft`), campaignId, null, "Draft", user.id, now),
    d1.prepare(`INSERT INTO campaign_imports
      (id,campaign_id,source_file_name,source_file_size,source_row_count,imported_row_count,processed_row_count,excluded_row_count,warning_count,warning_rows,failed_rows,duplicate_account_count,duplicate_contact_count,unique_account_count,accounts_consolidated,existing_accounts_matched,contacts_imported,status,requested_status,imported_by,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(
      payload.importId, campaignId, payload.sourceFileName.slice(0, 255), payload.sourceFileSize, payload.totalRows,
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, "Ready to Import", payload.requestedStatus, user.id, now, now,
    ),
  ];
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
  try { await d1.batch(statements); }
  catch (cause) {
    console.error("Campaign import initialization failed", cause);
    return Response.json({ error: "The import could not be initialized." }, { status: 500 });
  }
  return Response.json({ importId: payload.importId, campaignId, status: "Ready to Import", processedRows: 0, resumed: false }, { status: 201 });
}

async function importChunk(d1: D1Database, payload: CampaignImportChunkPayload, user: AuthorizedUser) {
  if (!payload.importId || !Array.isArray(payload.rows) || !payload.rows.length) return Response.json({ error: "A non-empty import chunk is required." }, { status: 400 });
  if (payload.rows.length > IMPORT_CHUNK_SIZE) return Response.json({ error: `Import chunks may contain at most ${IMPORT_CHUNK_SIZE} rows.` }, { status: 413 });
  const importRecord = await d1.prepare("SELECT id,campaign_id,status,processed_row_count,source_row_count,requested_status FROM campaign_imports WHERE id = ?")
    .bind(payload.importId).first<DbImport>();
  if (!importRecord) return Response.json({ error: "The import session was not found." }, { status: 404 });
  if (importRecord.status === "Completed" || importRecord.status === "Completed with Errors") {
    return Response.json({ importId: payload.importId, status: importRecord.status, processedRows: importRecord.processed_row_count, skipped: payload.rows.length });
  }

  const sanitized = payload.rows.map((row, index) => sanitizeRow(row, index));
  if (new Set(sanitized.map((row) => row.sourceRow)).size !== sanitized.length) return Response.json({ error: "A chunk cannot contain the same source row twice." }, { status: 400 });
  const sourceRows = sanitized.map((row) => row.sourceRow);
  const processed = await queryByValues<{ source_row_number: number }>(d1,
    "SELECT source_row_number FROM campaign_import_rows WHERE import_id = ? AND source_row_number IN", [payload.importId], sourceRows);
  const alreadyProcessed = new Set(processed.map((row) => row.source_row_number));
  const pendingInput = sanitized.filter((row) => !alreadyProcessed.has(row.sourceRow));
  if (!pendingInput.length) {
    return Response.json({ importId: payload.importId, status: "Importing", processedRows: importRecord.processed_row_count, skipped: sanitized.length });
  }

  const analysis = analyzeImportRows(pendingInput);
  const suppliedAccountKeys = new Map(sanitized.map((row) => [row.sourceRow, safeAccountKey(row)]));
  for (const row of analysis.rows) {
    row.accountKey = suppliedAccountKeys.get(row.sourceRow) || row.accountKey;
    if (row.accountKey.includes("|domain:") && !row.issues.some((issue) => issue.message.includes("conflicting websites"))) {
      row.issues.push({ severity: "warning", column: "account_name", message: "Similar account name has conflicting websites; these records will remain separate for review." });
    }
  }
  const accountCandidates = await findAccountCandidates(d1, analysis.rows);
  const accountIds = new Map<string, { id: string; existing: boolean }>();
  for (const row of analysis.rows) {
    if (row.excluded || row.issues.some((issue) => issue.severity === "error")) continue;
    if (accountIds.has(row.accountKey)) continue;
    const existing = matchExistingAccount({ accountName: row.account_name, website: row.website }, accountCandidates.map((candidate) => ({
      id: candidate.id, name: candidate.name, website: candidate.website || undefined,
      normalizedName: candidate.normalized_name || undefined, websiteDomain: candidate.website_domain || undefined,
    })));
    accountIds.set(row.accountKey, { id: existing?.id || stableId("account", row.accountKey), existing: Boolean(existing) });
  }

  const emails = [...new Set(analysis.rows.map((row) => normalize(row.email)).filter(Boolean))];
  const candidateAccountIds = [...new Set([...accountIds.values()].map((account) => account.id))];
  const existingContacts = deduplicateById([
    ...await queryByValues<DbContact>(d1, "SELECT id,account_id,first_name,last_name,email,normalized_email,import_match_key,office_phone,direct_phone,mobile_phone FROM contacts WHERE normalized_email IN", [], emails),
    ...await queryByValues<DbContact>(d1, "SELECT id,account_id,first_name,last_name,email,normalized_email,import_match_key,office_phone,direct_phone,mobile_phone FROM contacts WHERE lower(trim(email)) IN", [], emails),
    ...await queryByValues<DbContact>(d1, "SELECT id,account_id,first_name,last_name,email,normalized_email,import_match_key,office_phone,direct_phone,mobile_phone FROM contacts WHERE account_id IN", [], candidateAccountIds),
  ]);
  const contactByEmail = new Map(existingContacts.filter((contact) => contact.normalized_email || contact.email).map((contact) => [contact.normalized_email || normalize(contact.email), contact]));
  const contactByFallback = new Map(existingContacts.map((contact) => [contact.import_match_key || fallbackContactKey(contact.account_id, contact), contact]));
  const combinedContactKeys = analysis.rows.filter((row) => row.contactKey).map((row) => `${row.accountKey}|${row.contactKey}`);
  const priorContacts = await queryByValues<{ contact_key: string }>(d1,
    "SELECT contact_key FROM campaign_import_rows WHERE import_id = ? AND row_status = 'Imported' AND contact_key IN", [payload.importId], combinedContactKeys);
  const seenContactKeys = new Set(priorContacts.map((row) => row.contact_key));

  const campaign = await d1.prepare("SELECT owner_id,name FROM campaigns WHERE id = ?").bind(importRecord.campaign_id).first<{ owner_id: string; name: string }>();
  if (!campaign) return Response.json({ error: "The campaign for this import was not found." }, { status: 409 });
  const now = new Date().toISOString();
  const statements: D1PreparedStatement[] = [];
  for (const row of analysis.rows) {
    const rowId = stableId("import-row", `${payload.importId}|${row.sourceRow}`);
    const sourceData = JSON.stringify(Object.fromEntries(CSV_COLUMNS.map((column) => [column, row[column]])));
    const critical = row.issues.filter((issue) => issue.severity === "error").map((issue) => issue.message).join("; ");
    if (row.excluded || critical) {
      statements.push(importRowStatement(d1, rowId, payload.importId, row, null, null, sourceData,
        row.excluded ? "Excluded" : "Failed", critical || null, false, false, now));
      continue;
    }
    const account = accountIds.get(row.accountKey)!;
    const accountName = normalizeAccountName(row.account_name);
    const domain = websiteDomain(row.website);
    if (!account.existing) {
      statements.push(d1.prepare(`INSERT OR IGNORE INTO accounts
        (id,name,normalized_name,website_domain,owner_id,website,billing_city,billing_province,billing_country,shipping_city,shipping_province,shipping_country,description,account_source,created_by,salesforce_sync_status,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(
        account.id, row.account_name, accountName, domain || null, campaign.owner_id, row.website || null,
        row.city || null, row.province_state || null, row.country || null, row.city || null, row.province_state || null,
        row.country || null, `Imported for ${campaign.name}`, "CSV Import", user.id, "Local Only", now, now,
      ));
    }
    statements.push(d1.prepare("INSERT OR IGNORE INTO campaign_accounts (id,campaign_id,account_id,status,created_at,updated_at) VALUES (?,?,?,?,?,?)")
      .bind(stableId("campaign-account", `${importRecord.campaign_id}|${account.id}`), importRecord.campaign_id, account.id, "Not started", now, now));

    let contactId: string | null = null;
    let duplicateContact = false;
    let combinedContactKey: string | null = null;
    if (hasContactData(row)) {
      const email = normalize(row.email);
      const fallback = fallbackContactKey(account.id, row);
      const existingContact = email ? contactByEmail.get(email) : contactByFallback.get(fallback);
      contactId = existingContact?.id || stableId("contact", email ? `email|${email}` : fallback);
      combinedContactKey = `${row.accountKey}|${row.contactKey}`;
      duplicateContact = seenContactKeys.has(combinedContactKey);
      if (duplicateContact && !row.issues.some((issue) => issue.message.includes("Possible duplicate contact"))) {
        row.issues.push({ severity: "warning", message: "Possible duplicate contact; one contact record will be used." });
      }
      seenContactKeys.add(combinedContactKey);
      if (!existingContact) {
        statements.push(d1.prepare(`INSERT OR IGNORE INTO contacts
          (id,account_id,normalized_email,import_match_key,first_name,last_name,job_title,email,office_phone,office_extension,direct_phone,mobile_phone,mailing_city,mailing_province,mailing_country,owner_id,lead_source,description,do_not_call,email_opt_out,contact_status,contact_source,created_by,salesforce_sync_status,created_at,updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(
          contactId, account.id, email || null, fallback, row.first_name, row.last_name, row.job_title || null, row.email,
          row.office_phone || null, row.extension || null, row.direct_phone || null, row.mobile_phone || null,
          row.city || null, row.province_state || null, row.country || null, campaign.owner_id, "CSV Import",
          `Imported for ${campaign.name}`, 0, 0, "New", "CSV Import", user.id, "Local Only", now, now,
        ));
      }
      statements.push(d1.prepare("INSERT OR IGNORE INTO campaign_contacts (id,campaign_id,contact_id,status,callback_required,created_at,updated_at) VALUES (?,?,?,?,?,?,?)")
        .bind(stableId("campaign-contact", `${importRecord.campaign_id}|${contactId}`), importRecord.campaign_id, contactId, "Not Started", 0, now, now));
    }
    statements.push(importRowStatement(d1, rowId, payload.importId, row, account.id, contactId, sourceData,
      "Imported", null, account.existing, duplicateContact, now, combinedContactKey));
  }
  statements.push(d1.prepare(`UPDATE campaign_imports SET status = 'Importing', last_error = NULL,
    processed_row_count = (SELECT COUNT(*) FROM campaign_import_rows WHERE import_id = ?), updated_at = ? WHERE id = ?`)
    .bind(payload.importId, now, payload.importId));
  try { await d1.batch(statements); }
  catch (cause) {
    console.error("Campaign import chunk failed", cause);
    await d1.prepare("UPDATE campaign_imports SET status = 'Failed', last_error = ?, updated_at = ? WHERE id = ?")
      .bind("A database batch failed. The same chunk can be retried safely.", now, payload.importId).run();
    return Response.json({ error: "This batch could not be imported. Retry resumes without duplicating completed rows." }, { status: 500 });
  }
  const count = await d1.prepare("SELECT COUNT(*) AS count FROM campaign_import_rows WHERE import_id = ?").bind(payload.importId).first<{ count: number }>();
  return Response.json({ importId: payload.importId, status: "Importing", processedRows: count?.count || 0, skipped: alreadyProcessed.size });
}

async function finalizeImport(d1: D1Database, payload: CampaignImportFinalizePayload, user: AuthorizedUser) {
  if (!payload.importId) return Response.json({ error: "An import session is required." }, { status: 400 });
  const importRecord = await d1.prepare("SELECT id,campaign_id,status,processed_row_count,source_row_count,requested_status FROM campaign_imports WHERE id = ?")
    .bind(payload.importId).first<DbImport>();
  if (!importRecord) return Response.json({ error: "The import session was not found." }, { status: 404 });
  const counts = await d1.prepare(`SELECT
    COUNT(*) AS processed_rows,
    SUM(CASE WHEN row_status = 'Imported' THEN 1 ELSE 0 END) AS successful_rows,
    SUM(CASE WHEN row_status = 'Excluded' THEN 1 ELSE 0 END) AS excluded_rows,
    SUM(CASE WHEN row_status = 'Failed' THEN 1 ELSE 0 END) AS failed_rows,
    SUM(CASE WHEN row_status = 'Imported' AND issues LIKE '%"severity":"warning"%' THEN 1 ELSE 0 END) AS warning_rows,
    COUNT(DISTINCT CASE WHEN row_status = 'Imported' THEN account_id END) AS unique_accounts,
    COUNT(DISTINCT CASE WHEN row_status = 'Imported' THEN contact_id END) AS contacts_found,
    COUNT(DISTINCT CASE WHEN row_status = 'Imported' AND matched_existing_account = 1 THEN account_id END) AS existing_accounts_matched,
    SUM(CASE WHEN row_status = 'Imported' AND possible_duplicate_contact = 1 THEN 1 ELSE 0 END) AS possible_duplicate_contacts,
    SUM(CASE WHEN row_status = 'Imported' AND account_id IS NOT NULL THEN 1 ELSE 0 END) AS account_rows
    FROM campaign_import_rows WHERE import_id = ?`).bind(payload.importId).first<Record<string, number>>();
  const processedRows = counts?.processed_rows || 0;
  if (processedRows < importRecord.source_row_count) {
    return Response.json({ error: `${importRecord.source_row_count - processedRows} rows have not reached the server. Resume the import before finalizing.`, processedRows }, { status: 409 });
  }
  const summary: ImportSummary = {
    totalRows: importRecord.source_row_count,
    uniqueAccounts: counts?.unique_accounts || 0,
    contactsFound: counts?.contacts_found || 0,
    accountsConsolidated: Math.max(0, (counts?.account_rows || 0) - (counts?.unique_accounts || 0)),
    existingAccountsMatched: counts?.existing_accounts_matched || 0,
    possibleDuplicateContacts: counts?.possible_duplicate_contacts || 0,
    warningRows: counts?.warning_rows || 0,
    excludedRows: counts?.excluded_rows || 0,
    failedRows: counts?.failed_rows || 0,
    successfulRows: counts?.successful_rows || 0,
  };
  const status: ImportStatus = summary.failedRows ? "Completed with Errors" : "Completed";
  const now = new Date().toISOString();
  const statements = [
    d1.prepare(`UPDATE campaign_imports SET imported_row_count=?,processed_row_count=?,excluded_row_count=?,warning_count=?,warning_rows=?,failed_rows=?,duplicate_account_count=?,duplicate_contact_count=?,unique_account_count=?,accounts_consolidated=?,existing_accounts_matched=?,contacts_imported=?,status=?,last_error=NULL,completed_at=?,updated_at=? WHERE id=?`)
      .bind(summary.successfulRows, processedRows, summary.excludedRows, summary.warningRows, summary.warningRows,
        summary.failedRows, summary.accountsConsolidated, summary.possibleDuplicateContacts, summary.uniqueAccounts,
        summary.accountsConsolidated, summary.existingAccountsMatched, summary.contactsFound, status, now, now, payload.importId),
  ];
  if (importRecord.requested_status === "Pending Approval") {
    statements.push(d1.prepare("UPDATE campaigns SET status=?,launch_notes=?,status_changed_by=?,status_changed_at=?,updated_at=? WHERE id=?")
      .bind("Pending Approval", "Submitted for approval.", user.id, now, now, importRecord.campaign_id));
    statements.push(d1.prepare("INSERT OR IGNORE INTO campaign_status_history (id,campaign_id,previous_status,new_status,changed_by,created_at) VALUES (?,?,?,?,?,?)")
      .bind(stableId("status", `${importRecord.campaign_id}|Pending Approval`), importRecord.campaign_id, "Draft", "Pending Approval", user.id, now));
  }
  try { await d1.batch(statements); }
  catch (cause) {
    console.error("Campaign import finalization failed", cause);
    return Response.json({ error: "The rows were saved, but finalization failed. It is safe to retry." }, { status: 500 });
  }
  const result = await importResult(d1, importRecord.campaign_id, payload.importId, status, summary);
  return Response.json(result, { status: 200 });
}

async function importResult(d1: D1Database, campaignId: string, importId: string, status: ImportStatus, summary: ImportSummary) {
  const row = await d1.prepare("SELECT id,name,description,division,objective,product_focus,target_customer,target_market,status,expected_start_date,end_date,owner_id,instructions,launch_notes,locked,created_by,created_at FROM campaigns WHERE id = ?")
    .bind(campaignId).first<DbCampaign>();
  if (!row) throw new Error("Imported campaign is missing.");
  const accountRows = await d1.prepare("SELECT account_id FROM campaign_accounts WHERE campaign_id = ?").bind(campaignId).all<{ account_id: string }>();
  const contactRows = await d1.prepare("SELECT contact_id FROM campaign_contacts WHERE campaign_id = ?").bind(campaignId).all<{ contact_id: string }>();
  const participantRows = await d1.prepare("SELECT id,user_id,campaign_id,participation_type,can_receive_sqls,can_receive_tasks,can_assign_accounts,can_assign_contacts,included_in_caller_leaderboard,active FROM campaign_participants WHERE campaign_id = ?")
    .bind(campaignId).all<Record<string, string | number>>();
  const campaign: Campaign = {
    id: row.id, name: row.name, description: row.description, division: row.division, goal: row.objective,
    productFocus: row.product_focus, targetCustomer: row.target_customer, targetMarket: row.target_market,
    status: row.status, expectedStartDate: row.expected_start_date || "", endDate: row.end_date || undefined,
    ownerId: row.owner_id, launchNotes: row.launch_notes, locked: Boolean(row.locked),
    accountIds: accountRows.results.map((item) => item.account_id), contactIds: contactRows.results.map((item) => item.contact_id),
    accountCount: summary.uniqueAccounts, contactCount: summary.contactsFound, summary: row.description || row.objective,
    script: row.instructions.split(/\r?\n/).map((line) => line.trim()).filter(Boolean), keyQuestions: [],
    qualificationCriteria: [], handoffInstructions: [], createdBy: row.created_by, createdAt: row.created_at,
  };
  const participants = participantRows.results.map((item): CampaignParticipant => ({
    id: String(item.id), userId: String(item.user_id), campaignId: String(item.campaign_id), participationType: item.participation_type as ParticipationType,
    canReceiveSqls: Boolean(item.can_receive_sqls), canReceiveTasks: Boolean(item.can_receive_tasks),
    canAssignAccounts: Boolean(item.can_assign_accounts), canAssignContacts: Boolean(item.can_assign_contacts),
    includedInCallerLeaderboard: Boolean(item.included_in_caller_leaderboard), active: Boolean(item.active),
  }));
  return { importId, status, campaign, accounts: [], contacts: [], participants, summary };
}

function importRowStatement(d1: D1Database, id: string, importId: string, row: ImportRow, accountId: string | null,
  contactId: string | null, sourceData: string, rowStatus: string, importError: string | null,
  matchedExisting: boolean, duplicateContact: boolean, now: string, combinedContactKey?: string | null) {
  return d1.prepare(`INSERT OR IGNORE INTO campaign_import_rows
    (id,import_id,source_row_number,row_key,account_key,contact_key,account_id,contact_id,source_data,issues,excluded,row_status,import_error,matched_existing_account,possible_duplicate_contact,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(
    id, importId, row.sourceRow, `${importId}|${row.sourceRow}`, row.accountKey || null, combinedContactKey || null,
    accountId, contactId, sourceData, JSON.stringify(row.issues), row.excluded ? 1 : 0, rowStatus, importError,
    matchedExisting ? 1 : 0, duplicateContact ? 1 : 0, now, now,
  );
}

function sanitizeRow(row: ImportRow, index: number): ImportRow {
  const values = Object.fromEntries(CSV_COLUMNS.map((column) => [column, typeof row?.[column] === "string" ? row[column].slice(0, 1000).trim() : ""])) as Record<CsvColumn, string>;
  return {
    ...values, sourceRow: Number.isInteger(row?.sourceRow) && row.sourceRow >= 2 ? row.sourceRow : index + 2,
    excluded: Boolean(row?.excluded), issues: [], accountKey: safeAccountKey({ ...row, ...values }), contactKey: "", accountGroupSize: 1,
  };
}

function safeAccountKey(row: Pick<ImportRow, "account_name" | "website"> & Partial<Pick<ImportRow, "accountKey">>) {
  const name = normalizeAccountName(row.account_name);
  const supplied = row.accountKey?.trim();
  return supplied && (supplied === name || supplied.startsWith(`${name}|`)) ? supplied : `${name}${websiteDomain(row.website) ? `|${websiteDomain(row.website)}` : ""}`;
}

function fallbackContactKey(accountId: string, row: Pick<ImportRow, "first_name" | "last_name" | "office_phone" | "direct_phone" | "mobile_phone"> | DbContact) {
  const first = "first_name" in row ? row.first_name : "";
  const last = "last_name" in row ? row.last_name : "";
  const phone = (row.direct_phone || row.mobile_phone || row.office_phone || "").replace(/\D/g, "");
  return `${accountId}|${normalize(first)}|${normalize(last)}|${phone}`;
}

async function queryByValues<T>(d1: D1Database, sqlBeforeIn: string, fixedBindings: unknown[], values: (string | number)[]) {
  if (!values.length) return [] as T[];
  const found: T[] = [];
  for (let index = 0; index < values.length; index += 75) {
    const slice = values.slice(index, index + 75);
    const statement = d1.prepare(`${sqlBeforeIn} (${slice.map(() => "?").join(",")})`).bind(...fixedBindings, ...slice);
    found.push(...(await statement.all<T>()).results);
  }
  return found;
}

function deduplicateById<T extends { id: string }>(items: T[]) { return [...new Map(items.map((item) => [item.id, item])).values()]; }

async function findAccountCandidates(d1: D1Database, rows: ImportRow[]) {
  const normalizedNames = [...new Set(rows.map((row) => normalizeAccountName(row.account_name)).filter(Boolean))];
  const literalNames = [...new Set(rows.map((row) => normalize(row.account_name)).filter(Boolean))];
  const domains = [...new Set(rows.map((row) => websiteDomain(row.website)).filter(Boolean))];
  return deduplicateById([
    ...await queryByValues<DbAccount>(d1, "SELECT id,name,website,normalized_name,website_domain FROM accounts WHERE normalized_name IN", [], normalizedNames),
    ...await queryByValues<DbAccount>(d1, "SELECT id,name,website,normalized_name,website_domain FROM accounts WHERE lower(trim(name)) IN", [], literalNames),
    ...await queryByValues<DbAccount>(d1, "SELECT id,name,website,normalized_name,website_domain FROM accounts WHERE website_domain IN", [], domains),
  ]);
}

function validateStart(payload: CampaignImportStartPayload) {
  if (!payload || payload.action !== "start" || !payload.details || !payload.team) return "Campaign details and team are required.";
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(payload.importId || "")) return "A valid import session ID is required.";
  if (!payload.details.name?.trim()) return "Campaign name is required.";
  if (payload.details.name.trim().length > 160) return "Campaign name must be 160 characters or fewer.";
  if (!["Mammoth", "Lynx", "Stallion", "Other"].includes(payload.details.division)) return "Select a valid company or division.";
  const userIds = productionData.users.map((user) => user.id);
  if (!userIds.includes(payload.details.ownerId)) return "Select a valid campaign owner.";
  for (const selection of [payload.team.callerIds, payload.team.localRepIds, payload.team.productSmeIds]) {
    if (!Array.isArray(selection) || selection.some((id) => !userIds.includes(id))) return "One or more campaign participants are invalid.";
  }
  if (payload.details.startDate && payload.details.endDate && payload.details.endDate < payload.details.startDate) return "End date cannot be before the start date.";
  if (!["Draft", "Pending Approval"].includes(payload.requestedStatus)) return "Initial status must be Draft or Pending Approval.";
  if (!Number.isInteger(payload.totalRows) || payload.totalRows < 1 || payload.totalRows > MAX_IMPORT_ROWS) return `CSV files must contain 1 to ${MAX_IMPORT_ROWS.toLocaleString()} data rows.`;
  if (!Number.isInteger(payload.sourceFileSize) || payload.sourceFileSize < 0 || payload.sourceFileSize > MAX_IMPORT_FILE_BYTES) return "CSV files may not exceed 20 MB.";
  if (!payload.sourceFileName || payload.sourceFileName.length > 255) return "A valid source CSV file name is required.";
  return "";
}

function buildParticipants(campaignId: string, ownerId: string, team: CampaignImportStartPayload["team"]) {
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
    id: stableId("participant", `${campaignId}|${userId}|${type}`), campaignId, userId, participationType: type,
    canReceiveSqls: type === "Owner" || type === "Local Sales Representative",
    canReceiveTasks: type !== "Caller", canAssignAccounts: type === "Owner",
    canAssignContacts: type === "Owner", includedInCallerLeaderboard: type === "Caller", active: true,
  }));
}
