import assert from "node:assert/strict";
import test from "node:test";
import {
  MAX_IMPORT_FILE_BYTES, MAX_IMPORT_ROWS, PREVIEW_PAGE_SIZE, analyzeImportRows, analyzeImportRowsAsync,
  csvTemplate, matchExistingAccount, parseCsv, rejectedRowsCsv, stableId,
} from "../app/lib/campaignImport.ts";

const header = csvTemplate().split("\n")[0];
const csvRow = (account, index, overrides = {}) => {
  const values = {
    account_name: account, website: `https://${account.toLowerCase().replaceAll(" ", "")}.example`,
    first_name: `First${index}`, last_name: `Last${index}`, job_title: "Operations",
    email: `contact${index}@example.com`, office_phone: "+1 204 555 0100", extension: "",
    direct_phone: "", mobile_phone: "", city: "Winnipeg", province_state: "MB", country: "Canada",
    ...overrides,
  };
  return header.split(",").map((column) => values[column] ?? "").join(",");
};

test("CSV template has the supported columns and account-only example", () => {
  const rows = parseCsv(csvTemplate());
  assert.equal(rows.length, 3);
  assert.equal(rows[2].account_name, "Account Without Contact");
  assert.equal(rows[2].first_name, "");
});

test("quoted CSV values parse without shifting columns", () => {
  const rows = parseCsv(`${header}\n"Acme, Ltd",,Alex,Lee,,,,,,,,,\n`);
  assert.equal(rows[0].account_name, "Acme, Ltd");
  assert.equal(rows[0].first_name, "Alex");
});

test("one repeated account with many contacts is consolidated without warnings", () => {
  const rows = parseCsv(`${header}\n${Array.from({ length: 1000 }, (_, index) => csvRow("Prairie Aggregate Ltd", index)).join("\n")}\n`);
  const analysis = analyzeImportRows(rows);
  assert.equal(analysis.summary.uniqueAccounts, 1);
  assert.equal(analysis.summary.accountsConsolidated, 999);
  assert.equal(analysis.summary.contactsFound, 1000);
  assert.equal(analysis.summary.warningRows, 0);
  assert.equal(analysis.rows[0].accountGroupSize, 1000);
});

test("multiple accounts and multiple contacts preserve distinct records", () => {
  const rows = parseCsv(`${header}\n${csvRow("Acme", 1)}\n${csvRow("Acme", 2)}\n${csvRow("Beta", 3)}\n${csvRow("Beta", 4)}\n`);
  const summary = analyzeImportRows(rows).summary;
  assert.equal(summary.uniqueAccounts, 2);
  assert.equal(summary.contactsFound, 4);
  assert.equal(summary.accountsConsolidated, 2);
});

test("two different contacts at the same account remain distinct", () => {
  const rows = parseCsv(`${header}\n${csvRow("Acme", 1)}\n${csvRow("Acme", 2)}\n`);
  const summary = analyzeImportRows(rows).summary;
  assert.equal(summary.uniqueAccounts, 1);
  assert.equal(summary.contactsFound, 2);
  assert.equal(summary.possibleDuplicateContacts, 0);
});

test("likely duplicate contacts match by email first and are flagged for review", () => {
  const rows = parseCsv(`${header}\n${csvRow("Acme", 1, { email: "Alex@example.com" })}\n${csvRow("ACME", 2, { email: "alex@EXAMPLE.com" })}\n`);
  const summary = analyzeImportRows(rows).summary;
  assert.equal(summary.uniqueAccounts, 1);
  assert.equal(summary.contactsFound, 1);
  assert.equal(summary.possibleDuplicateContacts, 1);
  assert.equal(summary.warningRows, 1);
});

test("existing account matching accepts normalized names but rejects conflicting websites", () => {
  const candidates = [{ id: "account-1", name: "Acme Ltd.", website: "https://acme.example" }];
  assert.equal(matchExistingAccount({ accountName: "ACME", website: "acme.example" }, candidates)?.id, "account-1");
  assert.equal(matchExistingAccount({ accountName: "Acme", website: "different.example" }, candidates), undefined);
});

test("same normalized account name with conflicting websites stays separate and warns", () => {
  const rows = parseCsv(`${header}\n${csvRow("Acme Ltd", 1, { website: "https://acme.example" })}\n${csvRow("ACME", 2, { website: "https://different.example" })}\n`);
  const summary = analyzeImportRows(rows).summary;
  assert.equal(summary.uniqueAccounts, 2);
  assert.equal(summary.warningRows, 2);
});

test("mixed valid and invalid rows allow partial success and rejected CSV export", () => {
  const rows = parseCsv(`${header}\n${csvRow("Acme", 1)}\n,,Alex,Lee,,alex@example.com,,,,,,,Canada\n`);
  const analysis = analyzeImportRows(rows);
  assert.equal(analysis.summary.successfulRows, 1);
  assert.equal(analysis.summary.failedRows, 1);
  const rejected = rejectedRowsCsv(analysis.rows);
  assert.match(rejected.split("\n")[0], /import_error$/);
  assert.match(rejected, /Account name is required/);
});

test("warnings do not reject otherwise valid rows", () => {
  const rows = parseCsv(`${header}\nAcme,,Alex,Lee,,invalid-email,12,,,,,,Canada\n`);
  const summary = analyzeImportRows(rows).summary;
  assert.equal(summary.failedRows, 0);
  assert.equal(summary.warningRows, 1);
  assert.equal(summary.successfulRows, 1);
});

test("1k, 5k, 10k, and 25k row datasets validate at the supported boundary", () => {
  for (const size of [1000, 5000, 10000, 25000]) {
    const rows = parseCsv(`${header}\n${Array.from({ length: size }, (_, index) => csvRow(`Account ${index % 100}`, index)).join("\n")}\n`);
    const summary = analyzeImportRows(rows).summary;
    assert.equal(summary.totalRows, size);
    assert.equal(summary.successfulRows, size);
  }
  assert.equal(MAX_IMPORT_ROWS, 25000);
  assert.equal(MAX_IMPORT_FILE_BYTES, 20 * 1024 * 1024);
});

test("large async validation yields progress so the browser can remain responsive", async () => {
  const rows = parseCsv(`${header}\n${Array.from({ length: 25000 }, (_, index) => csvRow(`Account ${index % 100}`, index)).join("\n")}\n`);
  let progressEvents = 0;
  const analysis = await analyzeImportRowsAsync(rows, () => { progressEvents += 1; });
  assert.equal(analysis.summary.totalRows, 25000);
  assert.ok(progressEvents >= 50);
  assert.equal(PREVIEW_PAGE_SIZE, 100);
});

test("row limits are rejected clearly", () => {
  const tooMany = `${header}\n${Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, index) => csvRow("Acme", index)).join("\n")}\n`;
  assert.throws(() => parseCsv(tooMany), /maximum is 25,000/);
});

test("interrupted retry identities are deterministic and deduplicate memberships", () => {
  const importId = "import-resume-123";
  const accountId = stableId("account", "acme");
  const firstPass = [
    stableId("import-row", `${importId}|2`),
    stableId("campaign-account", `${importId}|${accountId}`),
    stableId("campaign-contact", `${importId}|contact-a`),
  ];
  const retried = [
    stableId("import-row", `${importId}|2`),
    stableId("campaign-account", `${importId}|${accountId}`),
    stableId("campaign-contact", `${importId}|contact-a`),
  ];
  assert.deepEqual(retried, firstPass);
  assert.equal(new Set([...firstPass, ...retried]).size, 3);
});
