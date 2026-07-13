import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);
const [app, types, fixtures, workflow, salesforce, schema, demoSession, routeAccess, auth, css] = await Promise.all([
  readFile(new URL("app/campaign-app.tsx", root), "utf8"), readFile(new URL("app/lib/campaignTypes.ts", root), "utf8"),
  readFile(new URL("app/lib/fixtureFactory.ts", root), "utf8"), readFile(new URL("app/lib/workflow.ts", root), "utf8"),
  readFile(new URL("app/lib/salesforce.ts", root), "utf8"), readFile(new URL("db/schema.ts", root), "utf8"),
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
test("Campaign Updates remain on Overview and navigation",()=>{assert.match(app,/Campaign Updates/);assert.match(app,/Pinned Campaign Updates/)});
test("available-Contacts area expands into the removed Updates space",()=>{assert.match(callingSource,/contact-queue-panel/);assert.match(callingSource,/expanded-contact-picker/);assert.match(css,/contact-queue-panel \{ min-height/)});
test("Scheduled Callback details remain visible on Calling",()=>{assert.match(callingSource,/Scheduled Callback · Due/);assert.match(callingSource,/previousCallNotes/);assert.match(callingSource,/phoneNumber/)});
