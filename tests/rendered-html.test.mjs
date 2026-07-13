import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function fetchApp(path = "/", init = {}) {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}-${Math.random()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(
    new Request(`http://localhost${path}`, init),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

async function startDemoSession() {
  const entry = await fetchApp("/demo");
  assert.equal(entry.status, 307);
  assert.equal(new URL(entry.headers.get("location")).pathname, "/demo/session");

  const session = await fetchApp("/demo/session");
  assert.equal(session.status, 303);
  assert.equal(new URL(session.headers.get("location")).pathname, "/demo");
  const setCookie = session.headers.get("set-cookie");
  assert.match(setCookie, /bd_demo_session=/);
  assert.match(setCookie, /HttpOnly/i);
  return setCookie.split(";", 1)[0];
}

test("/demo is publicly accessible as the predefined demo administrator", async () => {
  const cookie = await startDemoSession();
  const response = await fetchApp("/demo", { headers: { accept: "text/html", cookie } });
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /DEMO MODE/);
  assert.match(html, /Sample data only/);
  assert.match(html, /Demo Admin/);
  assert.match(html, /demo@example.com/);
  assert.match(html, /Exit Demo/);
});

test("production pages still require ChatGPT authentication", async () => {
  const anonymous = await fetchApp("/");
  assert.equal(anonymous.status, 307);
  assert.equal(new URL(anonymous.headers.get("location")).pathname, "/signin-with-chatgpt");

  const authenticated = await fetchApp("/", { headers: {
    accept: "text/html",
    "oai-authenticated-user-email": "michael@example.com",
    "oai-authenticated-user-full-name": "Michael%20Reimer",
    "oai-authenticated-user-full-name-encoding": "percent-encoded-utf-8",
  } });
  assert.equal(authenticated.status, 200);
  const html = await authenticated.text();
  assert.match(html, /Prairie Ridge Aggregates/);
  assert.doesNotMatch(html, /DEMO MODE/);
});

test("demo users only receive demo fixture records", async () => {
  const cookie = await startDemoSession();
  const response = await fetchApp("/demo", { headers: { accept: "text/html", cookie } });
  const html = await response.text();
  assert.match(html, /Prairie Fleet Renewal/);
  assert.match(html, /Red River Aggregates/);
  assert.doesNotMatch(html, /Prairie Ridge Aggregates/);

  const source = await readFile(new URL("../app/lib/demoData.ts", import.meta.url), "utf8");
  const ids = [...source.matchAll(/(?:id|campaignId|accountId|contactId|userId): "([^"]+)"/g)].map((match) => match[1]);
  assert.ok(ids.length > 0 && ids.every((id) => id.startsWith("demo-")));
  assert.equal(new Set(source.match(/demo-campaign-\d+/g)).size, 4);
  assert.equal(new Set(source.match(/demo-account-\d+/g)).size, 10);
  assert.equal(new Set(source.match(/demo-contact-\d+[a-z]/g)).size, 20);
  assert.match(source, /role: "Sales Rep"/);
  assert.match(source, /role: "Product SME"/);
});

test("external actions are disabled or simulated in demo mode", async () => {
  const cookie = await startDemoSession();
  const response = await fetchApp("/demo", { headers: { accept: "text/html", cookie } });
  const html = await response.text();
  assert.match(html, /Real calls, email, notifications, deletion and external sync are disabled/);
  assert.doesNotMatch(html, /href="tel:/);

  const app = await readFile(new URL("../app/campaign-app.tsx", import.meta.url), "utf8");
  assert.match(app, /demoMode \? <button className="call-link"/);
  assert.match(app, /No call was placed/);
  assert.match(app, /Salesforce synchronization and notifications remain disabled/);
});

test("exiting demo clears the isolated session and returns to protected login", async () => {
  const response = await fetchApp("/demo/exit", { method: "POST" });
  assert.equal(response.status, 303);
  assert.equal(new URL(response.headers.get("location")).pathname, "/");
  assert.match(response.headers.get("set-cookie"), /bd_demo_session=;/);
  assert.match(response.headers.get("set-cookie"), /Max-Age=0/i);

  const production = await fetchApp("/");
  assert.equal(production.status, 307);
  assert.equal(new URL(production.headers.get("location")).pathname, "/signin-with-chatgpt");
});

test("calling and campaign models retain launch and phone audit fields", async () => {
  const [page, data] = await Promise.all([
    readFile(new URL("../app/campaign-app.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/lib/campaignTypes.ts", import.meta.url), "utf8"),
  ]);
  assert.match(page, /This campaign is not ready to start yet/);
  assert.match(page, /Previous/);
  assert.match(page, /selectedPhoneType/);
  for (const field of ["officePhone", "officeExtension", "directPhone", "mobilePhone", "phoneType", "phoneNumber", "accountId", "campaignId"]) assert.match(data, new RegExp(field));
});
