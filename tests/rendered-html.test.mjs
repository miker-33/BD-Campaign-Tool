import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const REVIEW_ENV = { APP_MODE: "review", AUTH_ENABLED: "false", DATA_PROVIDER: "fixtures", EXTERNAL_WRITES_ENABLED: "false" };

async function fetchApp(path = "/") {
  const workerUrl = new URL("dist/server/index.js", root);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}-${Math.random()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(new Request(`https://review.example${path}`), { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) }, ...REVIEW_ENV }, { waitUntil() {}, passThroughOnException() {} });
}

test("production worker bundle exists", () => assert.ok(existsSync(new URL("dist/server/index.js", root))));

test("review app renders the campaign workspace", async () => {
  const response = await fetchApp("/");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /BD Campaign Tool/);
  assert.match(html, /Campaigns/);
  assert.match(html, /Callback List/);
});

test("calling route renders the simplified workflow shell", async () => {
  const response = await fetchApp("/campaigns/review-campaign-1/calling");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Call Outcome|Calling/);
});

test("obsolete callback scheduling UI is absent from active screen source", async () => {
  const ui = await readFile(new URL("app/campaign-ui.tsx", root), "utf8");
  assert.doesNotMatch(ui, /type="date".*Callback|callbackDate|callbackTime|Reschedule Callback|Schedule Callback/);
});
