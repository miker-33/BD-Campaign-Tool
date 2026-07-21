import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

test("large-import migration upgrades existing records and backfills match keys", () => {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE campaign_imports (
      id text PRIMARY KEY NOT NULL, campaign_id text NOT NULL, source_file_name text NOT NULL,
      source_row_count integer NOT NULL, imported_row_count integer NOT NULL, excluded_row_count integer NOT NULL,
      warning_count integer NOT NULL, duplicate_account_count integer NOT NULL, duplicate_contact_count integer NOT NULL,
      imported_by text NOT NULL, created_at text NOT NULL
    );
    CREATE TABLE campaign_import_rows (
      id text PRIMARY KEY NOT NULL, import_id text NOT NULL, source_row_number integer NOT NULL,
      account_id text, contact_id text, source_data text NOT NULL, issues text DEFAULT '[]' NOT NULL,
      excluded integer DEFAULT false NOT NULL, created_at text NOT NULL
    );
    CREATE TABLE accounts (id text PRIMARY KEY NOT NULL, name text NOT NULL, website text);
    CREATE TABLE contacts (id text PRIMARY KEY NOT NULL, email text NOT NULL);
    INSERT INTO accounts (id,name,website) VALUES ('a1','Acme Ltd.','https://www.acme.example/about');
    INSERT INTO contacts (id,email) VALUES ('c1',' ALEX@EXAMPLE.COM ');
  `);
  const migration = readFileSync(new URL("../drizzle/0003_cloudy_the_order.sql", import.meta.url), "utf8").replaceAll("--> statement-breakpoint", "");
  db.exec(migration);
  const account = db.prepare("SELECT normalized_name, website_domain FROM accounts WHERE id='a1'").get();
  const contact = db.prepare("SELECT normalized_email FROM contacts WHERE id='c1'").get();
  assert.equal(account.normalized_name, "acme");
  assert.equal(account.website_domain, "acme.example");
  assert.equal(contact.normalized_email, "alex@example.com");
  assert.equal(db.prepare("SELECT status FROM campaign_imports").all().length, 0);
  db.close();
});
