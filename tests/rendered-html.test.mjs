import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function fetchApp(path = "/", init = {}, origin = "http://localhost") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}-${Math.random()}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(
    new Request(`${origin}${path}`, init),
    { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
    { waitUntil() {}, passThroughOnException() {} },
  );
}

async function startDemoSession() {
  const origin = "https://demo.example";
  const entry = await fetchApp("/demo", { headers: { accept: "text/html" } }, origin);
  const setCookie = entry.headers.get("set-cookie");
  assert.equal(entry.status, 303);
  assert.equal(new URL(entry.headers.get("location")).pathname, "/demo/dashboard");
  assert.doesNotMatch(entry.headers.get("location"), /signin-with-chatgpt/);
  assert.match(setCookie, /^bd_demo_session=demo_[0-9a-f-]{36};/i);
  assert.match(setCookie, /Path=\/demo/i);
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  assert.match(setCookie, /Secure/i);
  assert.doesNotMatch(setCookie, /Domain=/i);

  const cookie = setCookie.split(";", 1)[0];
  const dashboard = await fetchApp("/demo/dashboard", {
    headers: { accept: "text/html", cookie },
  }, origin);
  return { cookie, dashboard, entry, origin };
}

test("/demo is public and redirects exactly once to the demo dashboard", async () => {
  const { dashboard, entry } = await startDemoSession();
  assert.equal(entry.headers.get("location"), "https://demo.example/demo/dashboard");
  assert.equal(dashboard.status, 200);
  assert.equal(dashboard.headers.get("location"), null);
  const html = await dashboard.text();
  assert.match(html, /DEMO MODE/);
  assert.match(html, /Sample data only/);
  assert.match(html, /Demo Admin/);
  assert.match(html, /demo@example.com/);
  assert.match(html, /Exit Demo/);
});

test("refreshing the demo dashboard preserves the server-side demo session", async () => {
  const { cookie, origin } = await startDemoSession();
  const refreshed = await fetchApp("/demo/dashboard", {
    headers: { accept: "text/html", cookie },
  }, origin);
  assert.equal(refreshed.status, 200);
  assert.equal(refreshed.headers.get("location"), null);
  assert.match(await refreshed.text(), /DEMO MODE/);
});

test("a rejected or missing demo cookie stops safely instead of looping", async () => {
  const entry = await fetchApp("/demo", { headers: { accept: "text/html" } }, "https://demo.example");
  assert.equal(entry.status, 303);

  const withoutCookie = await fetchApp("/demo/dashboard", {
    headers: { accept: "text/html" },
  }, "https://demo.example");
  assert.equal(withoutCookie.status, 200);
  assert.equal(withoutCookie.headers.get("location"), null);
  const html = await withoutCookie.text();
  assert.match(html, /Start a demo session/);
  assert.doesNotMatch(html, /Prairie Fleet Renewal/);
  assert.doesNotMatch(html, /signin-with-chatgpt/);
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
  const { dashboard } = await startDemoSession();
  const html = await dashboard.text();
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
  const { dashboard } = await startDemoSession();
  const html = await dashboard.text();
  assert.match(html, /Real calls, email, notifications, deletion and external sync are disabled/);
  assert.doesNotMatch(html, /href="tel:/);

  const app = await readFile(new URL("../app/campaign-app.tsx", import.meta.url), "utf8");
  assert.match(app, /demoMode \? <button className="call-link"/);
  assert.match(app, /No call was placed/);
  assert.match(app, /Salesforce synchronization and notifications remain disabled/);
});

test("exiting demo clears the isolated session and returns to protected login", async () => {
  const app = await readFile(new URL("../app/campaign-app.tsx", import.meta.url), "utf8");
  assert.match(app, /<form action=\{exitPath\} method="post">/);

  const { cookie, origin } = await startDemoSession();
  const response = await fetchApp("/demo/exit", { method: "POST", headers: { cookie } }, origin);
  assert.equal(response.status, 303);
  assert.equal(new URL(response.headers.get("location")).pathname, "/");
  assert.match(response.headers.get("set-cookie"), /bd_demo_session=;/);
  assert.match(response.headers.get("set-cookie"), /Max-Age=0/i);

  const afterExit = await fetchApp("/demo/dashboard", { headers: { accept: "text/html" } }, origin);
  const afterExitHtml = await afterExit.text();
  assert.match(afterExitHtml, /Start a demo session/);
  assert.doesNotMatch(afterExitHtml, /Prairie Fleet Renewal/);

  const production = await fetchApp("/");
  assert.equal(production.status, 307);
  assert.equal(new URL(production.headers.get("location")).pathname, "/signin-with-chatgpt");
});

test("route policy keeps public, demo, and production authentication separate", async () => {
  const policy = await readFile(new URL("../app/route-access.ts", import.meta.url), "utf8");
  const auth = await readFile(new URL("../app/chatgpt-auth.ts", import.meta.url), "utf8");
  assert.match(policy, /"public" \| "demo" \| "production"/);
  assert.match(policy, /pathname\.startsWith\("\/demo\/"\)/);
  assert.match(auth, /routeAccessFor\(returnPathname\) !== "production"/);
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
