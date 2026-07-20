import type { Account, Campaign, CampaignParticipant, Contact } from "./campaignTypes";

export const CSV_COLUMNS = [
  "account_name", "website", "first_name", "last_name", "job_title", "email",
  "office_phone", "extension", "direct_phone", "mobile_phone", "city",
  "province_state", "country",
] as const;

export type CsvColumn = typeof CSV_COLUMNS[number];
export type ImportSeverity = "warning" | "error";
export type ImportIssue = { column?: CsvColumn; message: string; severity: ImportSeverity };
export type ImportRow = Record<CsvColumn, string> & {
  sourceRow: number;
  excluded: boolean;
  issues: ImportIssue[];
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

export type CampaignImportPayload = {
  details: CampaignSetupDetails;
  team: CampaignSetupTeam;
  rows: ImportRow[];
  sourceFileName: string;
  requestedStatus: "Draft" | "Pending Approval";
};

export type CampaignImportResult = {
  campaign: Campaign;
  accounts: Account[];
  contacts: Contact[];
  participants: CampaignParticipant[];
  summary: ImportSummary;
};

export type ImportSummary = {
  totalRows: number;
  accountsFound: number;
  contactsFound: number;
  duplicateAccountsMerged: number;
  duplicateContactsMerged: number;
  warnings: number;
  blockedRows: number;
  excludedRows: number;
};

export function parseCsv(text: string): ImportRow[] {
  const records = parseCsvRecords(text.replace(/^\uFEFF/, ""));
  if (!records.length) throw new Error("The CSV file is empty.");
  const header = records[0].map((value) => value.trim().toLowerCase());
  const missing = CSV_COLUMNS.filter((column) => !header.includes(column));
  if (missing.length) throw new Error(`Missing required template columns: ${missing.join(", ")}`);
  return records.slice(1).map((record, index) => {
    const row = Object.fromEntries(CSV_COLUMNS.map((column) => [column, (record[header.indexOf(column)] ?? "").trim()])) as Record<CsvColumn, string>;
    return { ...row, sourceRow: index + 2, excluded: false, issues: [] };
  });
}

function parseCsvRecords(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') { cell += '"'; index += 1; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(cell); cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += char;
  }
  if (quoted) throw new Error("The CSV contains an unclosed quoted value.");
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export function analyzeImportRows(input: ImportRow[]): { rows: ImportRow[]; summary: ImportSummary } {
  const base = input.map((row) => ({ ...row, issues: validateRow(row) }));
  const seenAccounts = new Set<string>();
  const seenContacts = new Map<string, number>();
  let duplicateAccountsMerged = 0, duplicateContactsMerged = 0;

  const rows = base.map((row) => {
    const issues = [...row.issues];
    const accountKey = normalize(row.account_name);
    if (accountKey) {
      if (seenAccounts.has(accountKey)) {
        duplicateAccountsMerged += 1;
        issues.push({ severity: "warning", column: "account_name", message: "Duplicate account row; contacts will be grouped under one account." });
      } else seenAccounts.add(accountKey);
    }
    const contactKey = contactIdentity(row);
    if (accountKey && contactKey) {
      const combined = `${accountKey}|${contactKey}`;
      if (seenContacts.has(combined)) {
        duplicateContactsMerged += 1;
        issues.push({ severity: "warning", message: `Likely duplicate contact from row ${seenContacts.get(combined)}; one contact record will be used.` });
      } else seenContacts.set(combined, row.sourceRow);
    }
    return { ...row, issues };
  });

  const included = rows.filter((row) => !row.excluded);
  const accountKeys = new Set(included.map((row) => normalize(row.account_name)).filter(Boolean));
  const contactKeys = new Set(included.map((row) => {
    const accountKey = normalize(row.account_name);
    const contactKey = contactIdentity(row);
    return accountKey && contactKey ? `${accountKey}|${contactKey}` : "";
  }).filter(Boolean));
  return {
    rows,
    summary: {
      totalRows: rows.length,
      accountsFound: accountKeys.size,
      contactsFound: contactKeys.size,
      duplicateAccountsMerged,
      duplicateContactsMerged,
      warnings: included.reduce((count, row) => count + row.issues.filter((issue) => issue.severity === "warning").length, 0),
      blockedRows: included.filter((row) => row.issues.some((issue) => issue.severity === "error")).length,
      excludedRows: rows.filter((row) => row.excluded).length,
    },
  };
}

export function validateRow(row: Pick<ImportRow, CsvColumn>): ImportIssue[] {
  const issues: ImportIssue[] = [];
  const blank = CSV_COLUMNS.every((column) => !row[column].trim());
  if (blank) issues.push({ severity: "error", message: "Completely blank row." });
  else if (!row.account_name.trim()) issues.push({ severity: "error", column: "account_name", message: "Account name is required." });
  if (row.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) {
    issues.push({ severity: "warning", column: "email", message: "Email format looks invalid." });
  }
  for (const column of ["office_phone", "direct_phone", "mobile_phone"] as CsvColumn[]) {
    if (row[column] && !reasonablePhone(row[column])) issues.push({ severity: "warning", column, message: "Phone number contains unexpected characters or too few digits." });
  }
  if (row.extension && !/^[\dA-Za-z#*-]{1,10}$/.test(row.extension)) {
    issues.push({ severity: "warning", column: "extension", message: "Extension format looks unusual." });
  }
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

export function normalize(value: string) {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

function normalizePhone(value: string) { return value.replace(/\D/g, ""); }
function reasonablePhone(value: string) {
  const digits = normalizePhone(value);
  return /^[\d\s()+./#*-]+$/.test(value) && digits.length >= 7 && digits.length <= 15;
}

export function csvTemplate() {
  return `${CSV_COLUMNS.join(",")}\nPrairie Aggregate Ltd,https://prairieaggregate.example,Alex,Morgan,Operations Manager,alex@example.com,+1 204 555 0100,224,+1 204 555 0101,+1 204 555 0102,Brandon,MB,Canada\nPrairie Aggregate Ltd,https://prairieaggregate.example,Jamie,Chen,Fleet Manager,jamie@example.com,+1 204 555 0100,118,,+1 204 555 0103,Brandon,MB,Canada\nAccount Without Contact,https://account.example,,,,,,,,,Winnipeg,MB,Canada\n`;
}
