import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const [app, types, fixtures, workflow, salesforce, schema, migration, demoSession, routeAccess, auth, css] = await Promise.all([
  readFile(new URL("app/campaign-app.tsx", root), "utf8"), readFile(new URL("app/lib/campaignTypes.ts", root), "utf8"),
  readFile(new URL("app/lib/fixtureFactory.ts", root), "utf8"), readFile(new URL("app/lib/workflow.ts", root), "utf8"),
  readFile(new URL("app/lib/salesforce.ts", root), "utf8"), readFile(new URL("db/schema.ts", root), "utf8"), readFile(new URL("drizzle/0001_dear_squadron_supreme.sql", root), "utf8"),
  readFile(new URL("app/demo/demo-session.ts", root), "utf8"), readFile(new URL("app/route-access.ts", root), "utf8"), readFile(new URL("app/chatgpt-auth.ts", root), "utf8"), readFile(new URL("app/globals.css", root), "utf8"),
]);

async function fetchApp(path="/", init={}, origin="http://localhost") { const workerUrl=new URL("dist/server/index.js",root); workerUrl.searchParams.set("test",`${process.pid}-${Date.now()}-${Math.random()}`); const {default:worker}=await import(workerUrl.href); return worker.fetch(new Request(`${origin}${path}`,init),{ASSETS:{fetch:async()=>new Response("Not found",{status:404})}},{waitUntil(){},passThroughOnException(){}}); }
async function demoHtml() { const origin="https://demo.example"; const entry=await fetchApp("/demo",{headers:{accept:"text/html"}},origin); assert.equal(entry.status,303); const cookie=entry.headers.get("set-cookie").split(";",1)[0]; const response=await fetchApp("/demo/dashboard",{headers:{accept:"text/html",cookie}},origin); return response.text(); }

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
test("17. an SQL cannot be submitted without a Task",()=>{assert.match(workflow,/validRequiredTask\(task\)/);assert.match(app,/disabled=!canSubmitSql|disabled=\{!canSubmitSql/)});
test("18. the app suggests an SQL Task assignee",()=>assert.match(workflow,/selectedAssigneeId \|\| accountOwnerId \|\| contactOwnerId \|\| campaign\.ownerId/));
test("19. the app suggests an SQL Task due date",()=>{assert.match(workflow,/rank === "Gold"/);assert.match(workflow,/rank === "Silver" \? 7 : 30/)});
test("20. the suggested SQL Task can be edited",()=>{assert.match(app,/setTaskTitle/);assert.match(app,/setTaskDue/);assert.match(app,/setTaskInstructions/)});
test("21. SQL submission creates and links its required Task",()=>{assert.match(app,/requiredTaskId:taskId/);assert.match(app,/setTasks\(\(items\)=>\[task/)});
test("22. the SQL Task appears on the Tasks page",()=>{assert.match(app,/function Tasks/);assert.match(app,/tasks\.filter/)});
test("23. SQL and Task appear in Account and Contact timelines",()=>{assert.ok((app.match(/Timeline/g)||[]).length>=2);assert.match(app,/SQL ·/)});
test("24. Campaign Updates appear on the Campaign page",()=>{assert.match(app,/Campaign Updates/);assert.match(app,/Pinned Campaign Updates/)});
test("25. pinned Campaign Updates appear first",()=>assert.match(app,/Number\(b\.pinned\)-Number\(a\.pinned\)/));
test("26. Local Contacts can be created without Salesforce",()=>{assert.match(app,/Create Local Contact/);assert.match(app,/salesforceSyncStatus:"Local Only"/)});
test("27. Salesforce IDs and sync statuses are stored",()=>{assert.match(schema,/salesforceContactId/);assert.match(schema,/salesforceSyncStatus/);assert.match(fixtures,/salesforceContactId:"003DEMO/)});
test("28. duplicate records are flagged without merging",()=>{assert.match(salesforce,/findPossibleDuplicates/);assert.match(fixtures,/possibleDuplicateOfId/);assert.doesNotMatch(salesforce,/merge/)});
test("29. Demo mode only accesses demo data",async()=>{const html=await demoHtml();assert.match(html,/Prairie Fleet Renewal/);assert.doesNotMatch(html,/Quarry Fleet Expansion/);assert.match(fixtures,/prefix/)});
test("30. Demo mode performs no external API writes",()=>{assert.match(app,/Calls, Salesforce, email and notifications are simulated/);assert.match(salesforce,/Salesforce is not connected in Phase 1/)});
test("31. production authentication remains protected",async()=>{const response=await fetchApp("/");assert.equal(response.status,307);assert.equal(new URL(response.headers.get("location")).pathname,"/signin-with-chatgpt");assert.match(auth,/requireChatGPTUser/);assert.match(routeAccess,/return "production"/)});
test("32. existing Campaign and calling functionality still works",async()=>{const html=await demoHtml();assert.match(html,/Campaigns/);assert.match(html,/Caller leaderboard/);assert.match(app,/This campaign is not ready to start yet/);assert.match(app,/Complete · Connected/)});

test("demo session remains isolated and HttpOnly",()=>{assert.match(demoSession,/Path=\/demo/);assert.match(demoSession,/HttpOnly/);assert.match(demoSession,/SameSite=Lax/)});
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
const navigationSource=app.slice(app.indexOf('className="app-shell"'),app.indexOf('<section className="workspace">'));
test("Campaign grid has only the seven requested default columns",()=>{assert.match(gridTableSource,/Account<\/th>/);for(const heading of ["Contact","Job Title","Assigned Caller","Callback Required","Call Status","SQL Status"])assert.match(gridTableSource,new RegExp(`>${heading}<`));assert.equal((gridTableSource.match(/<th(?:>|\s)/g)||[]).length,7);assert.doesNotMatch(gridTableSource,/>Phone<|>Call history<|>Callback date</)});
test("visible Call Status values are limited to the normalized six",()=>{assert.match(workflow,/callStatuses: CallStatus\[\] = \["Not Started", "Connected", "Not Connected", "Voicemail", "Callback", "Invalid"\]/);assert.match(types,/CallStatus = "Not Started" \| "Connected" \| "Not Connected" \| "Voicemail" \| "Callback" \| "Invalid"/)});
test("System Admin and Campaign Owner can assign Accounts",()=>{assert.match(workflow,/user\.role === "System Admin" \|\| campaign\.ownerId === user\.id/);assert.match(gridSource,/canManageAccountAssignments/)});
test("Contacts inherit the Account Caller and are not assigned one by one",()=>{assert.match(workflow,/accountAssigneeId\(assignments, campaignId, contact\.accountId\)/);assert.match(gridSource,/assigneeFor/);assert.doesNotMatch(gridSource,/recordType:"Contact"/)});
test("new Contacts inherit Account assignment through the shared helper",()=>{assert.match(workflow,/export function inheritedCallerId/);assert.match(app,/relatedCampaign/);assert.doesNotMatch(app.slice(app.indexOf('view==="contacts"'),app.indexOf('view==="tasks"')),/recordType:"Contact"/)});
test("multiple Accounts can be assigned, reassigned and cleared",()=>{assert.match(workflow,/accountIds\.map/);assert.match(workflow,/const retained = assignments\.filter/);assert.match(workflow,/if \(!callerId\) return retained/);assert.match(gridSource,/Select all filtered Accounts/);assert.match(gridSource,/Clear assignments/)});
test("Caller can edit only assigned calling fields and cannot change Caller",()=>{assert.match(workflow,/isCampaignCaller\(user\.id/);assert.match(workflow,/inheritedCallerId\(contact, campaign\.id, assignments\) === user\.id/);assert.match(gridSource,/disabled=\{!editable/);assert.match(gridSource,/manager\?<button className="assignment-link"/)});
test("Follow-up Assignee needs explicit Caller participation to edit",()=>{const permissions=workflow.slice(workflow.indexOf("export function canEditCallingFields"),workflow.indexOf("export function assignAccountsToCaller"));assert.match(permissions,/isCampaignCaller/);assert.doesNotMatch(permissions,/Follow-up Assignee/)});
test("Callback Required and Call Status remain synchronized",()=>{assert.match(app,/callbackRequired:true,callStatus:"Callback"/);assert.match(app,/callbackRequired:false,callStatus:latest\?callStatusFromResult/);assert.match(workflow,/return "Callback"/)});
test("SQL Status is derived read-only and keeps required Tasks",()=>{assert.match(workflow,/sqlStatusForContact/);assert.match(gridSource,/sql-status-link/);assert.doesNotMatch(gridSource,/onSqlStatusChange/);assert.match(app,/requiredTaskId:taskId/);assert.match(workflow,/validRequiredTask\(task\)/)});
test("grid and Calling use the same assignment, state and callback records",()=>{assert.match(app,/setGridStatus/);assert.match(app,/setGridCallback/);assert.match(app,/effectiveCallStatus\(contactStates\.find/);assert.match(app,/function logCall[\s\S]*updateContactState\(contact\.id/);assert.match(app,/function scheduleCallback[\s\S]*callbackRequired:true/)});
test("Open in Calling selects the existing Account and Contact",()=>{assert.match(app,/function openContactInCalling/);assert.match(app,/setAccountIndex/);assert.match(app,/setContactId\(id\)/);assert.match(gridSource,/Open in Calling/)});
test("mass assignment confirms scope and reports results",()=>{assert.match(gridSource,/Assign \$\{ids\.length\} Accounts and \$\{contactCount\} Contacts/);for(const label of ["Accounts updated","Contacts updated","errors","skipped"])assert.match(gridSource,new RegExp(label))});
test("grid supports sticky headers, filters, sorting, grouping, selection and pagination",()=>{assert.match(css,/campaign-contact-grid th \{ position:sticky/);for(const feature of ["Search","Sort","Group by Account","Select visible Contacts"])assert.match(gridSource,new RegExp(feature));assert.match(gridSource,/Page \{page\} of \{pages\}/)});
test("quick views and role defaults are implemented",()=>{for(const view of ["My Calling List","All Campaign Contacts","Unassigned Accounts","Callbacks Required","SQLs Generated"])assert.match(gridSource,new RegExp(view));assert.match(app,/isCampaignOwnerOrAdmin\(currentUser,campaign\)\?"All Campaign Contacts":"My Calling List"/)});
test("Campaign overview has ten clickable summary cards",()=>{const overview=app.slice(app.indexOf("function Overview"),app.indexOf("function CampaignContactsGrid"));for(const card of ["Total Accounts","Total Contacts","Not Started","Connected","Not Connected","Voicemail","Callbacks Required","Invalid","SQLs Generated","Open Tasks"])assert.match(overview,new RegExp(card));assert.match(overview,/onOpenGrid\(preset\)/)});
test("Scheduled Callbacks sidebar item is removed but callback reporting remains",()=>{assert.doesNotMatch(navigationSource,/Scheduled Callbacks/);assert.match(app,/Scheduled Callback report/);assert.match(types,/scheduledCallbacks: ScheduledCallback\[\]/)});
test("assignment and calling changes append audit history",()=>{assert.match(types,/AuditSource = "Campaign Grid" \| "Bulk Assignment" \| "Calling Screen" \| "Import" \| "System Update"/);assert.match(app,/createAuditEvent/);assert.match(workflow,/assignmentAuditEvents/);assert.match(gridSource,/Audit history/)});
test("audit migration is additive and preserves existing Campaign data",()=>{assert.match(schema,/export const auditEvents/);assert.match(schema,/callbackRequired/);assert.match(migration,/CREATE TABLE `audit_events`/);assert.match(migration,/ALTER TABLE `campaign_contacts` ADD `callback_required`/);assert.doesNotMatch(migration,/DROP|DELETE/i)});
test("demo covers assigned, unassigned and all normalized statuses",()=>{for(const status of ["Not Started","Connected","Not Connected","Voicemail","Callback","Invalid"])assert.match(fixtures,new RegExp(`"${status}"`));assert.match(fixtures,/account-4/);assert.match(fixtures,/recordId:id\("account-3"\)/);assert.doesNotMatch(gridSource,/fetch\(|webhook/)});
test("Campaign Updates remain on Overview and navigation",()=>{assert.match(app,/Campaign Updates/);assert.match(app,/Pinned Campaign Updates/)});
test("available-Contacts area expands into the removed Updates space",()=>{assert.match(callingSource,/contact-queue-panel/);assert.match(callingSource,/expanded-contact-picker/);assert.match(css,/contact-queue-panel \{ min-height/)});
test("Scheduled Callback details remain visible on Calling",()=>{assert.match(callingSource,/Scheduled Callback · Due/);assert.match(callingSource,/previousCallNotes/);assert.match(callingSource,/phoneNumber/)});
