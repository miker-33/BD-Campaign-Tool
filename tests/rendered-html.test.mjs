import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(new Request("http://localhost/", { headers: { accept: "text/html" } }), { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } }, { waitUntil() {}, passThroughOnException() {} });
}

test("server renders the campaign application", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /BD Campaign Tool/);
  assert.match(html, /Campaigns/);
  assert.match(html, /Quarry Fleet Expansion/);
  assert.match(html, /Add pending campaign/);
});

test("calling and campaign models include launch and phone audit fields", async () => {
  const [page, data] = await Promise.all([
    readFile(new URL("../app/page.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/lib/sampleData.ts", import.meta.url), "utf8"),
  ]);
  assert.match(page, /This campaign is not ready to start yet/);
  assert.match(page, /Previous/);
  assert.match(page, /selectedPhoneType/);
  for (const field of ["officePhone", "officeExtension", "directPhone", "mobilePhone", "phoneType", "phoneNumber", "accountId", "campaignId"]) assert.match(data, new RegExp(field));
});
