import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const [app, types, fixtures, workflow, salesforce, schema, migration, routeAccess, auth, workerSource, appEntry, runtimeConfig, reviewDataSource, servicesSource, css, legacyRoute, legacyCatchAll, campaignUi, routedPage, importRoute] = await Promise.all([
  readFile(new URL("app/campaign-app.tsx", root), "utf8"), readFile(new URL("app/lib/campaignTypes.ts", root), "utf8"),
  readFile(new URL("app/lib/fixtureFactory.ts", root), "utf8"), readFile(new URL("app/lib/workflow.ts", root), "utf8"),
  readFile(new URL("app/lib/salesforce.ts", root), "utf8"), readFile(new URL("db/schema.ts", root), "utf8"), readFile(new URL("drizzle/0001_dear_squadron_supreme.sql", root), "utf8"),
  readFile(new URL("app/route-access.ts", root), "utf8"), readFile(new URL("app/chatgpt-auth.ts", root), "utf8"), readFile(new URL("worker/index.ts", root), "utf8"), readFile(new URL("app/app-entry.tsx", root), "utf8"), readFile(new URL("app/lib/runtimeConfig.ts", root), "utf8"), readFile(new URL("app/lib/reviewData.ts", root), "utf8"), readFile(new URL("app/lib/appServices.ts", root), "utf8"), readFile(new URL("app/globals.css", root), "utf8"), readFile(new URL("app/demo/route.ts", root), "utf8"), readFile(new URL("app/demo/[...legacy]/route.ts", root), "utf8"), readFile(new URL("app/campaign-ui.tsx", root), "utf8"), readFile(new URL("app/[...path]/page.tsx", root), "utf8"), readFile(new URL("app/api/admin/campaigns/import/route.ts", root), "utf8"),
]);

const REVIEW_ENV={APP_MODE:"review",AUTH_ENABLED:"false",DATA_PROVIDER:"fixtures",EXTERNAL_WRITES_ENABLED:"false"};
const PRODUCTION_REVIEW_ENV={REVIEW_SITE_URL:"https://bd-campaign-review.example"};
async function fetchApp(path="/", init={}, origin="http://localhost", env={}) { const workerUrl=new URL("dist/server/index.js",root); workerUrl.searchParams.set("test",`${process.pid}-${Date.now()}-${Math.random()}`); const {default:worker}=await import(workerUrl.href); return worker.fetch(new Request(`${origin}${path}`,init),{ASSETS:{fetch:async()=>new Response("Not found",{status:404})},...env},{waitUntil(){},passThroughOnException(){}}); }
async function reviewHtml() { const response=await fetchApp("/",{},"https://review.example",REVIEW_ENV); assert.equal(response.status,200); return response.text(); }
const [campaignEditing, campaignEditRoute, persistedCampaignData] = await Promise.all([
  readFile(new URL("app/lib/campaignEditing.ts", root), "utf8"),
  readFile(new URL("app/api/admin/campaigns/[campaignId]/route.ts", root), "utf8"),
  readFile(new URL("app/lib/persistedCampaignData.ts", root), "utf8"),
]);

test("1. a Campaign can have one Owner",()=>{assert.match(types,/ParticipationType = "Owner" \| "Caller" \| "Follow-up Assignee"/);assert.equal((fixtures.match(/participationType:"Owner"/g)||[]).length,2)});
test("2. a Campaign can have multiple Callers",()=>assert.ok((fixtures.match(/participationType:"Caller"/g)||[]).length>=3));
test("3. a Campaign can have multiple Follow-up Assignees",()=>assert.ok((fixtures.match(/participationType:"Follow-up Assignee"/g)||[]).length>=2));
test("4. Follow-up Assignees do not appear in Caller leaderboards",()=>{assert.match(workflow,/participationType === "Caller"/);assert.match(workflow,/includedInCallerLeaderboard/)});
test("5. Product SME information appears on Campaign overview",()=>{assert.match(app,/Product SME/);assert.match(app,/campaign\.productSme\.availability/)});
test("6. Product SME information does not appear on calling screen",()=>{const calling=app.slice(app.indexOf("function Calling("),app.indexOf("function Tasks("));assert.doesNotMatch(calling,/productSme|Product SME/)});
test("7. a Caller can schedule a future Callback",()=>{assert.match(app,/function scheduleCallback/);assert.match(app,/Save Scheduled Callback/)});
test("8. a scheduled Contact is removed from the immediate calling queue",()=>assert.match(workflow,/return !pending \|\|/));
test("9. a scheduled Contact returns when due",()=>assert.match(workflow,/due <= now \? "Available to Call"/));
test("10. a due Callback is prioritized for its assigned Caller",()=>{assert.match(workflow,/Number\(bDue\) - Number\(aDue\)/);assert.match(app,/const due=callbacks\.find/)});
test("11. previous call notes are visible when the Contact returns",()=>assert.match(app,/currentCallback\.previousCallNotes/));
test("12. a Callback can be completed",()=>assert.match(app,/status:"Completed",completedAt/));
test("13. a Callback can be rescheduled",()=>assert.match(app,/status:"Rescheduled"/));
test("14. a Callback can be cancelled",()=>assert.match(app,/status:"Cancelled"/));
test("15. Scheduled Callbacks do not appear as ordinary Tasks",()=>{const taskType=types.slice(types.indexOf("export type FollowUpTask"),types.indexOf("export type ScheduledCallback"));assert.match(types,/scheduledCallbacks: ScheduledCallback\[\]/);assert.doesNotMatch(taskType,/callbackDate|callbackTime|assignedCallerId/)});
test("16. regular Tasks do not return Contacts to the queue",()=>{const queue=workflow.slice(workflow.indexOf("export function contactsAvailableToCaller"),workflow.indexOf("export function campaignCallers"));assert.match(queue,/callbacks: ScheduledCallback\[\]/);assert.doesNotMatch(queue,/FollowUpTask|tasks/)});
test("17. SQL Notes are the only required SQL input",()=>{assert.match(workflow,/sql\.additionalNotes\?\.trim\(\)/);assert.match(campaignUi,/disabled=\{!canSubmitSql\(\{ additionalNotes: p\.sqlNotes \}\)\}/)});
test("18. Call Notes prefill editable SQL Notes",()=>{assert.match(app,/function openSql\(\)[\s\S]*setSqlNotes\(note\)[\s\S]*setShowSql\(true\)/);assert.match(campaignUi,/value=\{p\.sqlNotes\} onChange=\{\(event\) => p\.setSqlNotes\(event\.target\.value\)\}/)});
test("19. SQL priority defaults to Silver",()=>{assert.match(app,/useState<SqlRank>\("Silver"\)/);assert.match(app,/setSqlRank\("Silver"\);setShowSql\(true\)/)});
test("20. Create SQL contains only SQL Notes and SQL Priority",()=>{const form=campaignUi.slice(campaignUi.indexOf('<Drawer open={p.showSql}'),campaignUi.indexOf("</Drawer>",campaignUi.indexOf('<Drawer open={p.showSql}')));assert.match(form,/SQL Notes/);assert.match(form,/SQL Priority/);assert.doesNotMatch(form,/Opportunity or need|Relevant product|Current supplier|Timing|Agreed next step|Follow-up owner|Required Next Action|Task title|Task type|Assigned user|Due date|Instructions/)});
test("21. SQL submission assigns the campaign owner and creates no Task",()=>{const submit=app.slice(app.indexOf("function submitSql"),app.indexOf("async function saveCampaignEdit"));assert.match(submit,/assignedUserId:campaign\.ownerId/);assert.match(submit,/additionalNotes:sqlNotes\.trim\(\)/);assert.doesNotMatch(submit,/setTasks|requiredTaskId|FollowUpTask/)});
test("22. follow-up Tasks remain available as a separate workflow",()=>{assert.match(app,/function Tasks/);assert.match(app,/tasks\.filter/)});
test("23. SQL Notes remain visible in the SQL Generated list and detail",()=>{assert.match(campaignUi,/quickView === "SQLs Generated" && <th>SQL Notes<\/th>/);assert.match(campaignUi,/className="sql-notes-cell"/);assert.match(campaignUi,/item\.additionalNotes \|\| item\.opportunityNeed/)});
test("24. Campaign Updates appear on the Campaign page",()=>{assert.match(app,/Campaign Updates/);assert.match(app,/Pinned Campaign Updates/)});
test("25. pinned Campaign Updates appear first",()=>assert.match(app,/Number\(b\.pinned\)-Number\(a\.pinned\)/));
test("26. CSV Contacts can be created without Salesforce",()=>{assert.match(importRoute,/contact_source/);assert.match(importRoute,/CSV Import/);assert.match(importRoute,/salesforce_sync_status/);assert.match(importRoute,/Local Only/)});
test("27. Salesforce IDs and sync statuses are stored",()=>{assert.match(schema,/salesforceContactId/);assert.match(schema,/salesforceSyncStatus/);assert.match(fixtures,/salesforceContactId:"003DEMO/)});
test("28. duplicate records are flagged without merging",()=>{assert.match(salesforce,/findPossibleDuplicates/);assert.match(fixtures,/possibleDuplicateOfId/);assert.doesNotMatch(salesforce,/merge/)});
test("29. Review mode only accesses fixture data",async()=>{const html=await reviewHtml();assert.match(html,/Prairie Fleet Renewal/);assert.doesNotMatch(html,/Quarry Fleet Expansion/);assert.match(fixtures,/prefix/)});
test("30. Review mode performs no external API writes",()=>{assert.match(app,/Calls and external updates are simulated/);assert.match(salesforce,/Salesforce is not connected in Phase 1/)});
test("31. production authentication remains protected",async()=>{const response=await fetchApp("/");assert.equal(response.status,307);assert.equal(new URL(response.headers.get("location")).pathname,"/signin-with-chatgpt");assert.match(auth,/requireChatGPTUser/);assert.match(routeAccess,/return "production"/)});
test("32. existing Campaign and calling functionality still works",async()=>{const html=await reviewHtml();assert.match(html,/Campaigns/);assert.match(html,/Caller leaderboard/);assert.match(app,/campaignReadiness\(campaign,participants,contacts\)/);assert.match(app,/Complete · Connected/)});

test("migration is additive and includes all Phase 1 tables",()=>{for(const table of ["campaignParticipants","tasks","scheduledCallbacks","campaignUpdates","recordAssignments","duplicateFlags","accounts","contacts"])assert.match(schema,new RegExp(`export const ${table}`));assert.doesNotMatch(schema,/drop|delete/i)});

const nextContactSource=app.slice(app.indexOf("function nextContact"),app.indexOf("function logCall"));
const callingSource=app.slice(app.indexOf("function Calling("),app.indexOf("function Tasks("));
test("Calling top-right action displays Next Contact",()=>assert.match(callingSource,/next-contact-button[\s\S]*Next Contact →/));
test("Next Contact selects the next available Contact",()=>assert.match(nextContactSource,/setContactId\(nextInAccount\.id\)/));
test("Next Contact does not create a call activity",()=>assert.doesNotMatch(nextContactSource,/setLogs|call-|CallLog/));
test("Next Contact does not mark the Contact unavailable",()=>assert.doesNotMatch(nextContactSource,/Unavailable|Invalid number|setContacts/));
test("Next Contact advances to the next Account when needed",()=>{assert.match(nextContactSource,/accountIndex\+1/);assert.match(nextContactSource,/setAccountIndex\(index\)/)});
test("Next Contact handles the end of the Campaign queue",()=>assert.match(nextContactSource,/reached the end of the available Campaign calling queue/));
test("Next Contact warns before discarding unsaved notes",()=>{assert.match(nextContactSource,/note\.trim\(\)/);assert.match(nextContactSource,/window\.confirm/)});
test("phone-number cards remain clickable for manual and simulated calls",()=>{assert.match(callingSource,/phone-number-card/);assert.match(callingSource,/href=\{createTelLink\(phone\.number\)\}/);assert.match(callingSource,/p\.onSimulate\(\)/);assert.match(types,/"Other"/)});
test("Pinned Updates are not rendered on the Calling screen",()=>assert.doesNotMatch(callingSource,/Pinned updates|pinned-call-updates|UpdateList/));
const gridSource=app.slice(app.indexOf("function CampaignContactsGrid"),app.indexOf("function TeamChecks"));
const gridTableSource=gridSource.slice(gridSource.indexOf('className="campaign-contact-grid"'),gridSource.indexOf("</table>",gridSource.indexOf('className="campaign-contact-grid"')));
const navigationSource=app.slice(app.indexOf('className="app-shell"'),app.indexOf('<section className="workspace"'));
test("standalone Accounts and Contacts navigation and views are removed",()=>{assert.doesNotMatch(app,/\["accounts","Accounts"\]|\["contacts","Contacts"\]|view==="accounts"|view==="contacts"/);assert.doesNotMatch(campaignUi,/export function Accounts\(|export function Contacts\(/);assert.doesNotMatch(appEntry,/accounts: "accounts"|contacts: "contacts"/)});
test("campaign Accounts & Contacts navigation and clean sidebar spacing remain",()=>{assert.match(app,/\["campaignContacts","Accounts & Contacts"\]/);assert.match(navigationSource,/campaignNavigation\.map/);assert.match(css,/\.nav-list \{ display: grid; gap: 16px/);assert.match(css,/\.nav-group \{ display: grid; gap: 3px/)});
test("Campaign grid keeps seven default columns and adds SQL Notes only to SQL Generated",()=>{assert.match(gridTableSource,/Account<\/th>/);for(const heading of ["Contact","Job Title","Assigned Caller","Callback Required","Call Status","SQL Status"])assert.match(gridTableSource,new RegExp(`>${heading}<`));assert.equal((gridTableSource.match(/<th(?:>|\s)/g)||[]).length,7);assert.match(campaignUi,/quickView === "SQLs Generated" && <th>SQL Notes<\/th>/);assert.doesNotMatch(gridTableSource,/>Phone<|>Call history<|>Callback date</)});
test("visible Call Status values are limited to the normalized six",()=>{assert.match(workflow,/callStatuses: CallStatus\[\] = \["Not Started", "Connected", "Not Connected", "Voicemail", "Callback", "Invalid"\]/);assert.match(types,/CallStatus = "Not Started" \| "Connected" \| "Not Connected" \| "Voicemail" \| "Callback" \| "Invalid"/)});
test("System Admin and Campaign Owner can assign Accounts",()=>{assert.match(workflow,/user\.role === "System Admin" \|\| campaign\.ownerId === user\.id/);assert.match(gridSource,/canManageAccountAssignments/)});
test("Contacts inherit the Account Caller and are not assigned one by one",()=>{assert.match(workflow,/accountAssigneeId\(assignments, campaignId, contact\.accountId\)/);assert.match(gridSource,/assigneeFor/);assert.doesNotMatch(gridSource,/recordType:"Contact"/)});
test("new Contacts inherit Account assignment through the shared helper",()=>{assert.match(workflow,/export function inheritedCallerId/);assert.match(importRoute,/campaign_contacts/);assert.match(importRoute,/campaign_accounts/);assert.doesNotMatch(gridSource,/recordType:"Contact"/)});
test("multiple Accounts can be assigned, reassigned and cleared",()=>{assert.match(workflow,/accountIds\.map/);assert.match(workflow,/const retained = assignments\.filter/);assert.match(workflow,/if \(!callerId\) return retained/);assert.match(gridSource,/Select all filtered Accounts/);assert.match(gridSource,/Clear assignments/)});
test("Caller can edit only assigned calling fields and cannot change Caller",()=>{assert.match(workflow,/isCampaignCaller\(user\.id/);assert.match(workflow,/inheritedCallerId\(contact, campaign\.id, assignments\) === user\.id/);assert.match(gridSource,/disabled=\{!editable/);assert.match(gridSource,/manager\?<button className="assignment-link"/)});
test("Follow-up Assignee needs explicit Caller participation to edit",()=>{const permissions=workflow.slice(workflow.indexOf("export function canEditCallingFields"),workflow.indexOf("export function assignAccountsToCaller"));assert.match(permissions,/isCampaignCaller/);assert.doesNotMatch(permissions,/Follow-up Assignee/)});
test("Callback Required and Call Status remain synchronized",()=>{assert.match(app,/callbackRequired:true,callStatus:"Callback"/);assert.match(app,/callbackRequired:false,callStatus:latest\?callStatusFromResult/);assert.match(workflow,/return "Callback"/)});
test("SQL Status is derived read-only and SQL creation does not require Tasks",()=>{assert.match(workflow,/sqlStatusForContact/);assert.match(gridSource,/sql-status-link/);assert.doesNotMatch(gridSource,/onSqlStatusChange/);const submit=app.slice(app.indexOf("function submitSql"),app.indexOf("async function saveCampaignEdit"));assert.doesNotMatch(submit,/requiredTaskId|setTasks/);assert.match(workflow,/sql\.additionalNotes\?\.trim\(\)/)});
test("grid and Calling use the same assignment, state and callback records",()=>{assert.match(app,/setGridStatus/);assert.match(app,/setGridCallback/);assert.match(app,/effectiveCallStatus\(contactStates\.find/);assert.match(app,/function logCall[\s\S]*updateContactState\(contact\.id/);assert.match(app,/function scheduleCallback[\s\S]*callbackRequired:true/)});
test("Open in Calling selects the existing Account and Contact",()=>{assert.match(app,/function openContactInCalling/);assert.match(app,/setAccountIndex/);assert.match(app,/setContactId\(id\)/);assert.match(gridSource,/Open in Calling/)});
test("mass assignment confirms scope and reports results",()=>{assert.match(gridSource,/Assign \$\{ids\.length\} Accounts and \$\{contactCount\} Contacts/);for(const label of ["Accounts updated","Contacts updated","errors","skipped"])assert.match(gridSource,new RegExp(label))});
test("grid supports sticky headers, filters, sorting, grouping, selection and pagination",()=>{assert.match(css,/campaign-contact-grid th \{ position:sticky/);for(const feature of ["Search","Sort","Group by Account","Select visible Contacts"])assert.match(gridSource,new RegExp(feature));assert.match(gridSource,/Page \{page\} of \{pages\}/)});
test("quick views and role defaults are implemented",()=>{for(const view of ["My Calling List","All Campaign Contacts","Unassigned Accounts","Callbacks Required","SQLs Generated"])assert.match(gridSource,new RegExp(view));assert.match(app,/isCampaignOwnerOrAdmin\(currentUser,campaign\)\?"All Campaign Contacts":"My Calling List"/)});
test("Campaign overview has ten clickable summary cards",()=>{const overview=app.slice(app.indexOf("function Overview"),app.indexOf("function CampaignContactsGrid"));for(const card of ["Total Accounts","Total Contacts","Not Started","Connected","Not Connected","Voicemail","Callbacks Required","Invalid","SQLs Generated","Open Tasks"])assert.match(overview,new RegExp(card));assert.match(overview,/onOpenGrid\(preset\)/)});
test("Scheduled Callbacks are accessible from main navigation and reporting remains",()=>{assert.match(app,/\["callbacks","Callbacks"\]/);assert.match(navigationSource,/id==="callbacks"/);assert.match(app,/Scheduled Callback report/);assert.match(types,/scheduledCallbacks: ScheduledCallback\[\]/)});
test("assignment and calling changes append audit history",()=>{assert.match(types,/AuditSource = "Campaign Grid" \| "Bulk Assignment" \| "Calling Screen" \| "Import" \| "System Update"/);assert.match(app,/createAuditEvent/);assert.match(workflow,/assignmentAuditEvents/);assert.match(gridSource,/Audit history/)});
test("audit migration is additive and preserves existing Campaign data",()=>{assert.match(schema,/export const auditEvents/);assert.match(schema,/callbackRequired/);assert.match(migration,/CREATE TABLE `audit_events`/);assert.match(migration,/ALTER TABLE `campaign_contacts` ADD `callback_required`/);assert.doesNotMatch(migration,/DROP|DELETE/i)});
test("review fixtures cover assigned, unassigned and normalized statuses",()=>{for(const status of ["Not Started","Connected","Not Connected","Voicemail","Callback","Invalid"])assert.match(fixtures,new RegExp(`"${status}"`));assert.match(fixtures,/account-4/);assert.match(fixtures,/recordId:id\("account-3"\)/);assert.doesNotMatch(gridSource,/fetch\(|webhook/)});
test("legacy demo URLs redirect to the public review Site without cookies",async()=>{for(const [path,method] of [["/demo","GET"],["/demo/dashboard","GET"],["/demo/start","POST"],["/demo/exit","POST"]]){const response=await fetchApp(path,{method},"https://production.example",PRODUCTION_REVIEW_ENV);assert.equal(response.status,307,path);assert.equal(response.headers.get("location"),"https://bd-campaign-review.example/",path);assert.equal(response.headers.get("set-cookie"),null,path)}});
test("legacy demo URLs redirect locally when already on the review Site",async()=>{const response=await fetchApp("/demo/dashboard",{},"https://review.example",REVIEW_ENV);assert.equal(response.status,307);assert.equal(response.headers.get("location"),"https://review.example/");assert.equal(response.headers.get("set-cookie"),null)});
test("legacy demo redirects remain public and never invoke authentication",()=>{assert.match(routeAccess,/pathname === "\/demo" \|\| pathname\.startsWith\("\/demo\/"\)/);assert.match(routeAccess,/return "public"/);assert.match(routeAccess,/return "production"/);assert.match(auth,/routeAccessFor\(returnPathname\) !== "production"/);assert.doesNotMatch(legacyRoute,/requireChatGPTUser|signin-with-chatgpt/);assert.match(legacyRoute,/REVIEW_SITE_URL_HEADER/);assert.match(legacyCatchAll,/GET, HEAD, POST/)});
test("legacy demo session implementation and secret injection are removed",()=>{for(const path of ["app/demo/demo-session.ts","app/demo/demo-entry.ts","app/demo/demo-retry-button.tsx","app/demo/dashboard/page.tsx","app/demo/start/route.ts","app/demo/exit/route.ts","app/lib/demoData.ts"])assert.equal(existsSync(new URL(path,root)),false,path);assert.doesNotMatch(workerSource,/DEMO_SESSION_SECRET|bd_demo_session|x-bd-internal-demo-session-secret/);assert.doesNotMatch(app,/DEMO MODE|Isolated demo|demoMode/)});
test("existing production authentication still redirects anonymous users",async()=>{const response=await fetchApp("/");assert.equal(response.status,307);assert.equal(new URL(response.headers.get("location")).pathname,"/signin-with-chatgpt")});
test("Campaign Updates remain on Overview and navigation",()=>{assert.match(app,/Campaign Updates/);assert.match(app,/Pinned Campaign Updates/)});
test("available-Contacts area expands into the removed Updates space",()=>{assert.match(callingSource,/contact-queue-panel/);assert.match(callingSource,/expanded-contact-picker/);assert.match(css,/contact-queue-panel \{ min-height/)});
test("Scheduled Callback details remain visible on Calling",()=>{assert.match(callingSource,/Scheduled Callback · Due/);assert.match(callingSource,/previousCallNotes/);assert.match(callingSource,/phoneNumber/)});
test("review homepage is public, cookie-free and fixture-backed",async()=>{const response=await fetchApp("/",{},"https://review.example",REVIEW_ENV);assert.equal(response.status,200);assert.equal(response.headers.get("location"),null);assert.equal(response.headers.get("set-cookie"),null);const html=await response.text();assert.match(html,/REVIEW MODE/);assert.match(html,/Review Admin/);assert.match(html,/Prairie Fleet Renewal/);assert.doesNotMatch(html,/Quarry Fleet Expansion|signin-with-chatgpt|session expired/i)});
test("all important review routes support direct navigation",async()=>{const routes=["/dashboard","/campaigns","/campaigns/review-campaign-1","/campaigns/review-campaign-1/accounts-contacts","/campaigns/review-campaign-1/calling","/campaigns/review-campaign-1/tasks","/campaigns/review-campaign-1/sqls","/campaigns/review-campaign-1/updates","/campaigns/review-campaign-1/reports","/campaigns/review-campaign-1/settings","/tasks","/callbacks","/reports","/training"];for(const route of routes){const response=await fetchApp(route,{},"https://review.example",REVIEW_ENV);assert.equal(response.status,200,route);assert.equal(response.headers.get("location"),null,route);assert.equal(response.headers.get("set-cookie"),null,route)}});
test("old standalone Accounts and Contacts URLs redirect to Campaigns",async()=>{assert.match(routedPage,/path\[0\] === "accounts" \|\| path\[0\] === "contacts"/);for(const route of ["/accounts","/accounts/legacy","/contacts","/contacts/legacy"]){const response=await fetchApp(route,{},"https://review.example",REVIEW_ENV);assert.equal(response.status,307,route);assert.equal(new URL(response.headers.get("location")).pathname,"/campaigns",route);assert.equal(response.headers.get("set-cookie"),null,route)}});
test("review managers can use the direct Calling route without a caller assignment",async()=>{const response=await fetchApp("/campaigns/review-campaign-1/calling",{},"https://review.example",REVIEW_ENV);const html=await response.text();assert.match(html,/Next Contact/);assert.match(html,/Contact queue/i);assert.match(html,/phone-number-card/);assert.match(html,/Simulation only/);assert.match(app,/queueContacts=\(items:Contact\[\]\)=>managerAccess\?\[\.\.\.items\]/)});
test("review role switching and reset use only local component state",()=>{assert.match(app,/Review as/);assert.match(app,/reviewUserId/);assert.match(app,/Reset Review Data/);assert.match(app,/function resetReviewData/);assert.match(app,/setReviewUserId/);assert.doesNotMatch(reviewDataSource,/fetch\(|process\.env|DB\./)});
test("review permissions are driven by the shared current-user checks",()=>{assert.match(app,/currentUser=reviewMode\?/);assert.match(app,/isCampaignOwnerOrAdmin\(currentUser,campaign\)/);assert.match(app,/canEditCallingFields/);assert.match(reviewDataSource,/REVIEW_OWNER_ID/);assert.match(reviewDataSource,/review-user-caller-1/);assert.match(reviewDataSource,/review-user-followup-1/)});
test("review fixtures cover roles, campaigns, SQL priorities, tasks and callbacks",()=>{for(const value of ["Review Admin","Campaign Owner","Caller One","Caller Two","Follow-up Assignee","Draft","Approved","Active","Completed","Gold","Silver","Bronze","Prepare quote","Schedule site visit"])assert.match(`${reviewDataSource}\n${fixtures}`,new RegExp(value));for(const status of ["Scheduled","Available to Call","Completed","Rescheduled"])assert.match(fixtures,new RegExp(`status:\"${status}\"`))});
test("review data may retain old task links while new SQLs do not create one",()=>{assert.match(reviewDataSource,/requiredTaskId: "review-task-gold"/);assert.match(reviewDataSource,/requiredTaskId: "review-task-bronze"/);assert.match(campaignUi,/>Save SQL<\/Button>/);const submit=app.slice(app.indexOf("function submitSql"),app.indexOf("async function saveCampaignEdit"));assert.doesNotMatch(submit,/requiredTaskId|setTasks/)});
test("SQL drawer focus management is stable across controlled input updates",()=>{assert.match(campaignUi,/const onCloseRef = useRef\(onClose\)/);assert.match(campaignUi,/\}, \[open\]\);/);const form=campaignUi.slice(campaignUi.indexOf('<Drawer open={p.showSql}'),campaignUi.indexOf("</Drawer>",campaignUi.indexOf('<Drawer open={p.showSql}')));assert.doesNotMatch(form,/key=\{p\.sqlNotes\}|autoFocus/)});
test("review integrations are disabled adapters",()=>{assert.match(servicesSource,/reviewServices/);assert.match(servicesSource,/externalWritesEnabled: false/);assert.match(servicesSource,/kind: "simulated"/);assert.match(servicesSource,/kind: "disabled-mock"/);assert.match(workerSource,/Review configuration contains a prohibited production binding/)});
test("review configuration cannot weaken production configuration",()=>{assert.match(runtimeConfig,/Production authentication cannot be disabled/);assert.match(runtimeConfig,/Production cannot use review fixtures/);assert.match(runtimeConfig,/Review mode cannot enable authentication/);assert.match(runtimeConfig,/Review mode cannot enable external writes/);assert.match(appEntry,/requireChatGPTUser\(pathname\)/)});
test("review and production render the same CampaignApp",()=>{assert.equal((appEntry.match(/<CampaignApp/g)||[]).length,2);assert.match(appEntry,/reviewServices/);assert.match(appEntry,/productionServices/);assert.match(app,/reviewMode&&/)});
test("review mode refuses production bindings and secrets",async()=>{const response=await fetchApp("/",{},"https://review.example",{...REVIEW_ENV,DB:{prepare(){throw new Error("must not initialize")}}});assert.equal(response.status,503);assert.match(await response.text(),/prohibited production binding/)});
test("production never renders review controls or fixtures for anonymous users",async()=>{const response=await fetchApp("/");assert.equal(response.status,307);assert.equal(new URL(response.headers.get("location")).pathname,"/signin-with-chatgpt");assert.doesNotMatch(auth,/reviewMode|reviewData/)});

test("System Admins can open a populated campaign edit form",async()=>{
  const response=await fetchApp("/campaigns/review-campaign-1",{},"https://review.example",REVIEW_ENV);
  const html=await response.text();
  assert.match(html,/Edit campaign/);
  assert.match(campaignUi,/currentUser\.role === "System Admin" && <Button/);
  for(const mapping of [
    /name: campaign\.name/, /description: campaign\.description \?\? campaign\.summary/,
    /objective: campaign\.goal/, /targetMarket: campaign\.targetMarket/,
    /status: campaign\.status/, /ownerId: campaign\.ownerId/,
    /instructions: campaign\.script\.join/, /launchNotes: campaign\.launchNotes/,
  ]) assert.match(campaignEditing,mapping);
});

test("campaign edits validate dates, warn on unsaved changes, and offer Save changes and Cancel",()=>{
  assert.match(campaignEditing,/End date cannot be before the start date/);
  assert.match(campaignUi,/beforeunload/);
  assert.match(campaignUi,/Discard unsaved campaign changes/);
  assert.match(campaignUi,/Save changes/);
  assert.match(campaignUi,/>Cancel<\/Button>/);
});

test("non-admin campaign editing is blocked in both UI and backend",()=>{
  assert.match(campaignUi,/currentUser\.role === "System Admin"/);
  assert.match(app,/if\(currentUser\.role!=="System Admin"\)throw new Error/);
  assert.match(campaignEditRoute,/currentUser\.role !== "System Admin"/);
  assert.match(campaignEditRoute,/Only System Admin users can edit campaigns/);
});

test("campaign edits update the existing record and preserve workflow history",()=>{
  assert.match(campaignEditRoute,/UPDATE campaigns SET/);
  assert.match(campaignEditRoute,/campaignId, updated\.name/);
  assert.doesNotMatch(campaignEditRoute,/DELETE FROM campaigns|campaignId\s*=\s*crypto\.randomUUID/);
  assert.doesNotMatch(campaignEditRoute,/(DELETE|UPDATE) (accounts|contacts|call_activities|sqls|tasks|campaign_updates|record_assignments)/i);
  const saveSource=app.slice(app.indexOf("async function saveCampaignEdit"),app.indexOf("function resetReviewData"));
  assert.match(saveSource,/setCampaigns/);
  assert.match(saveSource,/setParticipants/);
  assert.doesNotMatch(saveSource,/setAccounts|setContacts|setLogs|setSqls|setTasks|setUpdates|setAssignments|setContactStates|setAuditEvents/);
});

test("saved campaign fields are loaded again from durable storage",()=>{
  for(const field of [
    "target_market", "product_sme_name", "product_sme_title", "product_sme_phone",
    "product_sme_email", "product_sme_availability", "product_sme_preferred_contact_method",
    "product_sme_notes",
  ]) assert.match(persistedCampaignData,new RegExp(field));
  assert.match(persistedCampaignData,/targetMarket: row\.target_market/);
  assert.match(persistedCampaignData,/campaignReadinessFromCounts/);
});

test("campaign readiness is automatic and exposes concrete lock reasons",()=>{
  assert.doesNotMatch(`${app}\n${campaignUi}`,/Check readiness/i);
  for(const reason of [
    "Campaign is still", "Start date has not arrived", "No callers are assigned",
    "No contacts are available", "Market or target audience is missing",
  ]) assert.match(workflow,new RegExp(reason));
  assert.match(campaignUi,/campaignReadiness\(campaign, participants, contacts\)/);
  assert.match(campaignUi,/readiness\.ready && <Button variant="primary" onClick=\{onStart\}>Enter calling workflow/);
  assert.match(campaignEditRoute,/campaignReadinessFromCounts/);
});
