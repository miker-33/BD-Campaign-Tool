import type { Account, Campaign, CampaignParticipant, Contact } from "./campaignTypes";

export const CSV_COLUMNS = [
  "account_name", "website", "first_name", "last_name", "job_title", "email",
  "office_phone", "extension", "direct_phone", "mobile_phone", "city",
  "province_state", "country",
] as const;

export const MAX_IMPORT_ROWS = 25_000;
export const MAX_IMPORT_FILE_BYTES = 20 * 1024 * 1024;
export const IMPORT_CHUNK_SIZE = 250;
export const PREVIEW_PAGE_SIZE = 100;

export type CsvColumn = typeof CSV_COLUMNS[number];
export type ImportSeverity = "warning" | "error";
export type ImportIssue = { column?: CsvColumn; message: string; severity: ImportSeverity };
export type ImportStatus = "Uploaded" | "Validating" | "Ready to Import" | "Importing" | "Completed" | "Completed with Errors" | "Failed";
export type ImportStage = "Uploading" | "Parsing" | "Validating" | "Checking contacts/accounts" | "Importing" | "Finalizing";
export type ImportProgress = { stage: ImportStage; current: number; total: number; message: string };

export type ImportRow = Record<CsvColumn, string> & {
  sourceRow: number;
  excluded: boolean;
  issues: ImportIssue[];
  accountKey: string;
  contactKey: string;
  accountGroupSize: number;
};

export type CampaignSetupDetails = {
  name: string;
  description: string;
  division: "Mammoth" | "Lynx" | "Stallion" | "Other";
  objective: string;
  productFocus: string;
  targetCustomer: string;
  startDate: string;
  endDate: string;
  ownerId: string;
  instructions: string;
};

export type CampaignSetupTeam = {
  callerIds: string[];
  localRepIds: string[];
  productSmeIds: string[];
};

export type CampaignImportStartPayload = {
  action: "start";
  importId: string;
  details: CampaignSetupDetails;
  team: CampaignSetupTeam;
  sourceFileName: string;
  sourceFileSize: number;
  totalRows: number;
  requestedStatus: "Draft" | "Pending Approval";
};

export type CampaignImportChunkPayload = {
  action: "chunk";
  importId: string;
  rows: ImportRow[];
};

export type CampaignImportCheckPayload = { action: "check"; rows: ImportRow[] };
export type CampaignImportFinalizePayload = { action: "finalize"; importId: string };
export type CampaignImportPayload = CampaignImportStartPayload | CampaignImportCheckPayload | CampaignImportChunkPayload | CampaignImportFinalizePayload;

export type CampaignImportResult = {
  importId: string;
  status: ImportStatus;
  campaign: Campaign;
  accounts: Account[];
  contacts: Contact[];
  participants: CampaignParticipant[];
  summary: ImportSummary;
};

export type ImportSummary = {
  totalRows: number;
  uniqueAccounts: number;
  contactsFound: number;
  accountsConsolidated: number;
  existingAccountsMatched: number;
  possibleDuplicateContacts: number;
  warningRows: number;
  excludedRows: number;
  failedRows: number;
  successfulRows: number;
};

export const emptyImportSummary = (): ImportSummary => ({
  totalRows: 0, uniqueAccounts: 0, contactsFound: 0, accountsConsolidated: 0,
  existingAccountsMatched: 0, possibleDuplicateContacts: 0, warningRows: 0,
  excludedRows: 0, failedRows: 0, successfulRows: 0,
});

export function parseCsv(text: string): ImportRow[] {
  const records = parseCsvRecords(text.replace(/^\uFEFF/, ""));
  return recordsToRows(records);
}

export async function parseCsvAsync(text: string, onProgress?: (current: number, total: number) => void): Promise<ImportRow[]> {
  const clean = text.replace(/^\uFEFF/, "");
  const records: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  const yieldEvery = 64 * 1024;
  for (let index = 0; index < clean.length; index += 1) {
    const char = clean[index];
    if (char === '"') {
      if (quoted && clean[index + 1] === '"') { cell += '"'; index += 1; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) { row.push(cell); cell = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && clean[index + 1] === "\n") index += 1;
      row.push(cell); records.push(row); row = []; cell = "";
    } else cell += char;
    if (index > 0 && index % yieldEvery === 0) { onProgress?.(index, clean.length); await yieldToBrowser(); }
  }
  if (quoted) throw new Error("The CSV contains an unclosed quoted value.");
  if (cell.length || row.length) { row.push(cell); records.push(row); }
  onProgress?.(clean.length, clean.length);
  return recordsToRows(records);
}

function parseCsvRecords(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') { cell += '"'; index += 1; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) { row.push(cell); cell = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += char;
  }
  if (quoted) throw new Error("The CSV contains an unclosed quoted value.");
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function recordsToRows(records: string[][]): ImportRow[] {
  if (!records.length) throw new Error("The CSV file is empty.");
  const header = records[0].map((value) => value.trim().toLowerCase());
  const missing = CSV_COLUMNS.filter((column) => !header.includes(column));
  if (missing.length) throw new Error(`Missing required template columns: ${missing.join(", ")}`);
  if (records.length - 1 > MAX_IMPORT_ROWS) throw new Error(`This file contains ${records.length - 1}. The maximum is ${MAX_IMPORT_ROWS.toLocaleString()} data rows.`);
  return records.slice(1).map((record, index) => {
    const values = Object.fromEntries(CSV_COLUMNS.map((column) => [column, (record[header.indexOf(column)] ?? "").trim()])) as Record<CsvColumn, string>;
    return { ...values, sourceRow: index + 2, excluded: false, issues: [], accountKey: "", contactKey: "", accountGroupSize: 1 };
  });
}

export function analyzeImportRows(input: ImportRow[]): { rows: ImportRow[]; summary: ImportSummary } {
  return analyzePreparedRows(input.map((row) => ({ ...row, issues: validateRow(row) })));
}

export async function analyzeImportRowsAsync(input: ImportRow[], onProgress?: (current: number, total: number) => void): Promise<{ rows: ImportRow[]; summary: ImportSummary }> {
  const prepared: ImportRow[] = [];
  for (let index = 0; index < input.length; index += 1) {
    prepared.push({ ...input[index], issues: validateRow(input[index]) });
    if (index > 0 && index % 500 === 0) { onProgress?.(index, input.length); await yieldToBrowser(); }
  }
  onProgress?.(input.length, input.length);
  await yieldToBrowser();
  return analyzePreparedRows(prepared);
}

function analyzePreparedRows(prepared: ImportRow[]): { rows: ImportRow[]; summary: ImportSummary } {
  const accountGroups = new Map<string, ImportRow[]>();
  for (const row of prepared) {
    const key = normalizeAccountName(row.account_name);
    if (!key) continue;
    const group = accountGroups.get(key);
    if (group) group.push(row);
    else accountGroups.set(key, [row]);
  }

  const accountMeta = new Map<number, { key: string; size: number; issue?: ImportIssue }>();
  for (const [nameKey, group] of accountGroups) {
    const domains = new Set(group.map((row) => websiteDomain(row.website)).filter(Boolean));
    const conflict = domains.size > 1;
    for (const row of group) {
      const domain = websiteDomain(row.website);
      accountMeta.set(row.sourceRow, {
        key: conflict ? `${nameKey}|domain:${domain || "unspecified"}` : nameKey,
        size: group.length,
        issue: conflict ? { severity: "warning", column: "account_name", message: "Similar account name has conflicting websites; these records will remain separate for review." } : undefined,
      });
    }
  }

  const seenContacts = new Map<string, number>();
  let possibleDuplicateContacts = 0;
  const rows = prepared.map((row) => {
    const meta = accountMeta.get(row.sourceRow) ?? { key: "", size: 1 };
    const issues = meta.issue ? [...row.issues, meta.issue] : [...row.issues];
    const identity = contactIdentity(row);
    const combined = meta.key && identity ? `${meta.key}|${identity}` : "";
    if (combined && seenContacts.has(combined)) {
      possibleDuplicateContacts += 1;
      issues.push({ severity: "warning", message: `Possible duplicate contact from row ${seenContacts.get(combined)}; one contact record will be used.` });
    } else if (combined) seenContacts.set(combined, row.sourceRow);
    return { ...row, issues, accountKey: meta.key, contactKey: identity, accountGroupSize: meta.size };
  });

  const included = rows.filter((row) => !row.excluded);
  const failedRows = included.filter((row) => row.issues.some((issue) => issue.severity === "error")).length;
  const valid = included.filter((row) => !row.issues.some((issue) => issue.severity === "error"));
  const accountKeys = new Set(valid.map((row) => row.accountKey).filter(Boolean));
  const contactKeys = new Set(valid.map((row) => row.accountKey && row.contactKey ? `${row.accountKey}|${row.contactKey}` : "").filter(Boolean));
  const validAccountRows = valid.filter((row) => row.accountKey).length;
  return {
    rows,
    summary: {
      totalRows: rows.length,
      uniqueAccounts: accountKeys.size,
      contactsFound: contactKeys.size,
      accountsConsolidated: Math.max(0, validAccountRows - accountKeys.size),
      existingAccountsMatched: 0,
      possibleDuplicateContacts,
      warningRows: included.filter((row) => row.issues.some((issue) => issue.severity === "warning")).length,
      excludedRows: rows.filter((row) => row.excluded).length,
      failedRows,
      successfulRows: valid.length,
    },
  };
}

export function validateRow(row: Pick<ImportRow, CsvColumn>): ImportIssue[] {
  const issues: ImportIssue[] = [];
  const blank = CSV_COLUMNS.every((column) => !row[column].trim());
  if (blank) issues.push({ severity: "error", message: "Completely blank row." });
  else if (!row.account_name.trim()) issues.push({ severity: "error", column: "account_name", message: "Account name is required." });
  if (row.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) issues.push({ severity: "warning", column: "email", message: "Email format looks invalid." });
  for (const column of ["office_phone", "direct_phone", "mobile_phone"] as CsvColumn[]) {
    if (row[column] && !reasonablePhone(row[column])) issues.push({ severity: "warning", column, message: "Phone number contains unexpected characters or too few digits." });
  }
  if (row.extension && !/^[\dA-Za-z#*-]{1,10}$/.test(row.extension)) issues.push({ severity: "warning", column: "extension", message: "Extension format looks unusual." });
  return issues;
}

export function hasContactData(row: Pick<ImportRow, CsvColumn>) {
  return ["first_name", "last_name", "job_title", "email", "office_phone", "extension", "direct_phone", "mobile_phone"]
    .some((column) => row[column as CsvColumn].trim());
}

export function contactIdentity(row: Pick<ImportRow, CsvColumn>) {
  if (!hasContactData(row)) return "";
  if (row.email.trim()) return `email:${normalize(row.email)}`;
  const name = normalize(`${row.first_name} ${row.last_name}`);
  const phone = normalizePhone(row.direct_phone || row.mobile_phone || row.office_phone);
  return name || phone ? `name:${name}|phone:${phone}` : `row:${"sourceRow" in row ? row.sourceRow : ""}`;
}

export function normalize(value: string) { return value.trim().toLocaleLowerCase().replace(/\s+/g, " "); }

export function normalizeAccountName(value: string) {
  const suffixes = new Set(["inc", "incorporated", "ltd", "limited", "llc", "corp", "corporation", "company", "co", "lp"]);
  return value.normalize("NFKD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase().replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ").trim().split(/\s+/).filter((token) => token && !suffixes.has(token)).join(" ");
}

export function websiteDomain(value: string) {
  if (!value.trim()) return "";
  try { return new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`).hostname.toLocaleLowerCase().replace(/^www\./, ""); }
  catch { return normalize(value).replace(/^www\./, "").split("/")[0]; }
}

export function stableId(prefix: string, value: string) {
  let first = 0xdeadbeef;
  let second = 0x41c6ce57;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    first = Math.imul(first ^ code, 2654435761);
    second = Math.imul(second ^ code, 1597334677);
  }
  first = Math.imul(first ^ (first >>> 16), 2246822507) ^ Math.imul(second ^ (second >>> 13), 3266489909);
  second = Math.imul(second ^ (second >>> 16), 2246822507) ^ Math.imul(first ^ (first >>> 13), 3266489909);
  return `${prefix}-${(second >>> 0).toString(36)}${(first >>> 0).toString(36)}`;
}

export type ExistingAccountCandidate = {
  id: string;
  name: string;
  website?: string;
  normalizedName?: string;
  websiteDomain?: string;
};

export function matchExistingAccount(row: { accountName: string; website: string }, candidates: ExistingAccountCandidate[]) {
  const rowName = normalizeAccountName(row.accountName);
  const rowDomain = websiteDomain(row.website);
  return candidates.find((candidate) => {
    const candidateName = normalizeAccountName(candidate.name) || candidate.normalizedName || "";
    const candidateDomain = candidate.websiteDomain || websiteDomain(candidate.website || "");
    if (rowDomain && candidateDomain && rowDomain !== candidateDomain) return false;
    return candidateName === rowName || Boolean(rowDomain && candidateDomain === rowDomain);
  });
}

export function rejectedRowsCsv(rows: ImportRow[]) {
  const rejected = rows.filter((row) => !row.excluded && row.issues.some((issue) => issue.severity === "error"));
  const header = [...CSV_COLUMNS, "import_error"].join(",");
  return `${header}\n${rejected.map((row) => [...CSV_COLUMNS.map((column) => csvCell(row[column])), csvCell(row.issues.filter((issue) => issue.severity === "error").map((issue) => issue.message).join("; "))].join(",")).join("\n")}\n`;
}

function csvCell(value: string) { return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value; }
function normalizePhone(value: string) { return value.replace(/\D/g, ""); }
function reasonablePhone(value: string) { const digits = normalizePhone(value); return /^[\d\s()+./#*-]+$/.test(value) && digits.length >= 7 && digits.length <= 15; }
function yieldToBrowser() { return new Promise<void>((resolve) => setTimeout(resolve, 0)); }

export function csvTemplate() {
  return `${CSV_COLUMNS.join(",")}\nPrairie Aggregate Ltd,https://prairieaggregate.example,Alex,Morgan,Operations Manager,alex@example.com,+1 204 555 0100,224,+1 204 555 0101,+1 204 555 0102,Brandon,MB,Canada\nPrairie Aggregate Ltd,https://prairieaggregate.example,Jamie,Chen,Fleet Manager,jamie@example.com,+1 204 555 0100,118,,+1 204 555 0103,Brandon,MB,Canada\nAccount Without Contact,https://account.example,,,,,,,,,Winnipeg,MB,Canada\n`;
}
