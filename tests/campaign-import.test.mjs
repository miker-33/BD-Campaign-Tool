import assert from "node:assert/strict";
import test from "node:test";
import { analyzeImportRows, csvTemplate, parseCsv } from "../app/lib/campaignImport.ts";

test("CSV template has the supported columns and account-only example", () => {
  const rows = parseCsv(csvTemplate());
  assert.equal(rows.length, 3);
  assert.equal(rows[2].account_name, "Account Without Contact");
  assert.equal(rows[2].first_name, "");
});

test("quoted CSV values parse without shifting columns", () => {
  const rows = parseCsv(`${csvTemplate().split("\n")[0]}\n"Acme, Ltd",,Alex,Lee,,,,,,,,,\n`);
  assert.equal(rows[0].account_name, "Acme, Ltd");
  assert.equal(rows[0].first_name, "Alex");
});

test("duplicate account rows are grouped and reported", () => {
  const analysis = analyzeImportRows(parseCsv(csvTemplate()));
  assert.equal(analysis.summary.accountsFound, 2);
  assert.equal(analysis.summary.duplicateAccountsMerged, 1);
  assert.equal(analysis.summary.contactsFound, 2);
});

test("likely duplicate contacts are merged by account and email", () => {
  const header = csvTemplate().split("\n")[0];
  const rows = parseCsv(`${header}\nAcme,,Alex,Lee,,alex@example.com,,,,,,,Canada\nACME,,Alex,Lee,,ALEX@example.com,,,,,,,Canada\n`);
  const analysis = analyzeImportRows(rows);
  assert.equal(analysis.summary.accountsFound, 1);
  assert.equal(analysis.summary.contactsFound, 1);
  assert.equal(analysis.summary.duplicateContactsMerged, 1);
});

test("missing account names block included rows but exclusion unblocks them", () => {
  const header = csvTemplate().split("\n")[0];
  const rows = parseCsv(`${header}\n,,Alex,Lee,,alex@example.com,,,,,,,Canada\n`);
  assert.equal(analyzeImportRows(rows).summary.blockedRows, 1);
  assert.equal(analyzeImportRows([{ ...rows[0], excluded: true }]).summary.blockedRows, 0);
});

test("email and phone format issues are warnings rather than blocking errors", () => {
  const header = csvTemplate().split("\n")[0];
  const rows = parseCsv(`${header}\nAcme,,Alex,Lee,,invalid-email,12,,,,,,Canada\n`);
  const analysis = analyzeImportRows(rows);
  assert.equal(analysis.summary.blockedRows, 0);
  assert.equal(analysis.summary.warnings, 2);
});
