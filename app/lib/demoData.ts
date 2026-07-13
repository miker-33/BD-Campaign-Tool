import type { CampaignData } from "./campaignTypes";

const playbook = {
  goal: "8 qualified opportunities",
  summary: "Sample campaign used to demonstrate research, calling, qualification, assignment, and reporting without touching production systems.",
  script: [
    "Hi, this is Demo Admin with Mammoth Equipment. I am calling about equipment planning for your operation.",
    "We are speaking with teams reviewing fleet capacity, uptime, and replacement timing.",
    "Could I ask two quick questions to see whether a sales follow-up would be useful?",
  ],
  keyQuestions: [
    "Which equipment categories are under review?",
    "What timing or operational issue is driving the project?",
    "Who else participates in the equipment decision?",
  ],
  qualificationCriteria: [
    "Relevant fleet or service requirement.",
    "A timing, budget, uptime, or capacity driver is identified.",
    "The contact agrees to a follow-up or requests information.",
  ],
  handoffInstructions: [
    "Select Gold, Silver, or Bronze.",
    "Include need, timing, decision process, and requested next action.",
  ],
};

export const demoData: CampaignData = {
  users: [
    { id: "demo-user-admin", name: "Demo Admin", email: "demo@example.com", role: "Admin" },
    { id: "demo-user-bdr-1", name: "Jordan Lee", email: "jordan.lee@example.com", role: "BDR" },
    { id: "demo-user-bdr-2", name: "Samira Khan", email: "samira.khan@example.com", role: "BDR" },
    { id: "demo-user-sales", name: "Alex Roy", email: "alex.roy@example.com", role: "Sales Rep" },
    { id: "demo-user-sme", name: "Taylor Morgan", email: "taylor.morgan@example.com", role: "Product SME" },
  ],
  campaigns: [
    { id: "demo-campaign-1", name: "Prairie Fleet Renewal", targetMarket: "Prairie aggregate and construction operators", status: "Active", expectedStartDate: "2026-07-06", startDate: "2026-07-06", ownerId: "demo-user-admin", launchNotes: "Demo campaign is approved and ready for simulated calling.", locked: false, accountIds: ["demo-account-1", "demo-account-2", "demo-account-3"], ...playbook },
    { id: "demo-campaign-2", name: "Northern Mine Support", targetMarket: "Remote mines and mine-service contractors", status: "Approved", expectedStartDate: "2026-07-14", ownerId: "demo-user-bdr-1", launchNotes: "Sales and product SME coverage confirmed.", locked: false, accountIds: ["demo-account-4", "demo-account-5", "demo-account-6"], ...playbook },
    { id: "demo-campaign-3", name: "Municipal Equipment Planning", targetMarket: "Municipal public works departments", status: "Pending Approval", expectedStartDate: "2026-07-27", ownerId: "demo-user-bdr-2", launchNotes: "Pending final review of sample talk track.", locked: true, accountIds: ["demo-account-7", "demo-account-8"], ...playbook },
    { id: "demo-campaign-4", name: "Compact Equipment Follow-up", targetMarket: "Landscaping and owner-operated contractors", status: "Completed", expectedStartDate: "2026-05-04", startDate: "2026-05-04", ownerId: "demo-user-sales", launchNotes: "Completed sample campaign retained for reporting.", locked: true, accountIds: ["demo-account-9", "demo-account-10"], ...playbook },
  ],
  accounts: [
    { id: "demo-account-1", name: "Red River Aggregates", market: "Aggregate production", size: "95 employees", status: "In progress", notes: "Two-pit operator reviewing loader capacity and summer uptime.", history: ["Jul 7 — Assigned to Demo Admin.", "Jul 9 — Operations manager requested a follow-up."] },
    { id: "demo-account-2", name: "Buffalo Plains Civil", market: "Civil construction", size: "145 employees", status: "Connected", notes: "Roadbuilding contractor planning fall equipment replacements.", history: ["Jul 8 — Connected with fleet manager.", "Jul 8 — Product SME task assigned."] },
    { id: "demo-account-3", name: "Westwind Earthworks", market: "Earthmoving", size: "62 employees", status: "Not started", notes: "Owner-led contractor with new subdivision work.", history: ["No sample call activity yet."] },
    { id: "demo-account-4", name: "Aurora Mine Services", market: "Mining services", size: "230 employees", status: "In progress", notes: "Remote maintenance contracts make service response critical.", history: ["Jul 10 — Procurement voicemail logged."] },
    { id: "demo-account-5", name: "Shield Rock Mining", market: "Open-pit mining", size: "410 employees", status: "Connected", notes: "Evaluating articulated trucks for a 2027 expansion.", history: ["Jul 10 — Discovery call completed.", "Jul 11 — Gold SQL created."] },
    { id: "demo-account-6", name: "Polar Site Logistics", market: "Remote-site logistics", size: "120 employees", status: "In progress", notes: "Interested in cold-weather packages and parts availability.", history: ["Jul 11 — Mobile call not connected."] },
    { id: "demo-account-7", name: "City of Lakeview Works", market: "Municipal public works", size: "180 employees", status: "Not started", notes: "Sample municipality preparing a five-year capital plan.", history: ["Account research complete."] },
    { id: "demo-account-8", name: "Prairie County Roads", market: "Municipal roads", size: "78 employees", status: "Not started", notes: "Maintains rural road and drainage infrastructure.", history: ["Territory assignment pending."] },
    { id: "demo-account-9", name: "Greenline Landscapes", market: "Commercial landscaping", size: "46 employees", status: "Complete", notes: "Completed campaign account with a compact-loader opportunity.", history: ["May 9 — SQL accepted by local sales rep."] },
    { id: "demo-account-10", name: "Cedar Ridge Contracting", market: "General contracting", size: "54 employees", status: "Complete", notes: "Completed sample account retained for reports.", history: ["May 12 — Follow-up completed."] },
  ],
  contacts: [
    { id: "demo-contact-1a", accountId: "demo-account-1", name: "Morgan Ellis", title: "Operations Manager", officePhone: "+1 204 555 0101", officeExtension: "201", directPhone: "+1 204 555 0201", mobilePhone: "+1 204 555 0301", email: "morgan.ellis@example.com", location: "Brandon, MB", status: "Connected" },
    { id: "demo-contact-1b", accountId: "demo-account-1", name: "Casey Brooks", title: "Fleet Coordinator", officePhone: "+1 204 555 0101", officeExtension: "118", directPhone: "+1 204 555 0202", mobilePhone: "+1 204 555 0302", email: "casey.brooks@example.com", location: "Brandon, MB", status: "Voicemail" },
    { id: "demo-contact-2a", accountId: "demo-account-2", name: "Drew Sinclair", title: "Fleet Manager", officePhone: "+1 306 555 0102", officeExtension: "302", directPhone: "+1 306 555 0201", mobilePhone: "+1 306 555 0301", email: "drew.sinclair@example.com", location: "Regina, SK", status: "Connected" },
    { id: "demo-contact-2b", accountId: "demo-account-2", name: "Riley Chen", title: "Project Director", officePhone: "+1 306 555 0102", officeExtension: "145", directPhone: "+1 306 555 0202", mobilePhone: "+1 306 555 0302", email: "riley.chen@example.com", location: "Regina, SK", status: "New" },
    { id: "demo-contact-3a", accountId: "demo-account-3", name: "Jamie Foster", title: "Owner", officePhone: "+1 403 555 0103", officeExtension: "101", directPhone: "+1 403 555 0201", mobilePhone: "+1 403 555 0301", email: "jamie.foster@example.com", location: "Calgary, AB", status: "New" },
    { id: "demo-contact-3b", accountId: "demo-account-3", name: "Robin Price", title: "Site Superintendent", officePhone: "+1 403 555 0103", officeExtension: "112", directPhone: "+1 403 555 0202", mobilePhone: "+1 403 555 0302", email: "robin.price@example.com", location: "Calgary, AB", status: "New" },
    { id: "demo-contact-4a", accountId: "demo-account-4", name: "Avery Wolfe", title: "Procurement Lead", officePhone: "+1 780 555 0104", officeExtension: "420", directPhone: "+1 780 555 0201", mobilePhone: "+1 780 555 0301", email: "avery.wolfe@example.com", location: "Edmonton, AB", status: "Voicemail" },
    { id: "demo-contact-4b", accountId: "demo-account-4", name: "Skyler Singh", title: "Maintenance Manager", officePhone: "+1 780 555 0104", officeExtension: "214", directPhone: "+1 780 555 0202", mobilePhone: "+1 780 555 0302", email: "skyler.singh@example.com", location: "Fort McMurray, AB", status: "New" },
    { id: "demo-contact-5a", accountId: "demo-account-5", name: "Cameron Stone", title: "Mine Manager", officePhone: "+1 867 555 0105", officeExtension: "505", directPhone: "+1 867 555 0201", mobilePhone: "+1 867 555 0301", email: "cameron.stone@example.com", location: "Yellowknife, NT", status: "Connected" },
    { id: "demo-contact-5b", accountId: "demo-account-5", name: "Emerson Park", title: "Capital Projects Lead", officePhone: "+1 867 555 0105", officeExtension: "508", directPhone: "+1 867 555 0202", mobilePhone: "+1 867 555 0302", email: "emerson.park@example.com", location: "Yellowknife, NT", status: "Called" },
    { id: "demo-contact-6a", accountId: "demo-account-6", name: "Quinn Harper", title: "Logistics Director", officePhone: "+1 780 555 0106", officeExtension: "601", directPhone: "+1 780 555 0203", mobilePhone: "+1 780 555 0303", email: "quinn.harper@example.com", location: "Grande Prairie, AB", status: "Called" },
    { id: "demo-contact-6b", accountId: "demo-account-6", name: "Parker Reed", title: "Service Manager", officePhone: "+1 780 555 0106", officeExtension: "616", directPhone: "+1 780 555 0204", mobilePhone: "+1 780 555 0304", email: "parker.reed@example.com", location: "Grande Prairie, AB", status: "New" },
    { id: "demo-contact-7a", accountId: "demo-account-7", name: "Hayden Walsh", title: "Public Works Director", officePhone: "+1 204 555 0107", officeExtension: "710", directPhone: "+1 204 555 0207", mobilePhone: "+1 204 555 0307", email: "hayden.walsh@example.com", location: "Lakeview, MB", status: "New" },
    { id: "demo-contact-7b", accountId: "demo-account-7", name: "Reese Bennett", title: "Fleet Supervisor", officePhone: "+1 204 555 0107", officeExtension: "718", directPhone: "+1 204 555 0208", mobilePhone: "+1 204 555 0308", email: "reese.bennett@example.com", location: "Lakeview, MB", status: "New" },
    { id: "demo-contact-8a", accountId: "demo-account-8", name: "Rowan Grant", title: "Roads Manager", officePhone: "+1 306 555 0108", officeExtension: "801", directPhone: "+1 306 555 0208", mobilePhone: "+1 306 555 0308", email: "rowan.grant@example.com", location: "Moose Jaw, SK", status: "New" },
    { id: "demo-contact-8b", accountId: "demo-account-8", name: "Finley Moore", title: "Purchasing Coordinator", officePhone: "+1 306 555 0108", officeExtension: "812", directPhone: "+1 306 555 0209", mobilePhone: "+1 306 555 0309", email: "finley.moore@example.com", location: "Moose Jaw, SK", status: "New" },
    { id: "demo-contact-9a", accountId: "demo-account-9", name: "Dakota Green", title: "General Manager", officePhone: "+1 204 555 0109", officeExtension: "901", directPhone: "+1 204 555 0209", mobilePhone: "+1 204 555 0309", email: "dakota.green@example.com", location: "Winnipeg, MB", status: "Connected" },
    { id: "demo-contact-9b", accountId: "demo-account-9", name: "Sage Coleman", title: "Equipment Lead", officePhone: "+1 204 555 0109", officeExtension: "918", directPhone: "+1 204 555 0210", mobilePhone: "+1 204 555 0310", email: "sage.coleman@example.com", location: "Winnipeg, MB", status: "Connected" },
    { id: "demo-contact-10a", accountId: "demo-account-10", name: "Kendall Ross", title: "President", officePhone: "+1 403 555 0110", officeExtension: "100", directPhone: "+1 403 555 0211", mobilePhone: "+1 403 555 0311", email: "kendall.ross@example.com", location: "Red Deer, AB", status: "Connected" },
    { id: "demo-contact-10b", accountId: "demo-account-10", name: "Marley Scott", title: "Operations Coordinator", officePhone: "+1 403 555 0110", officeExtension: "110", directPhone: "+1 403 555 0212", mobilePhone: "+1 403 555 0312", email: "marley.scott@example.com", location: "Red Deer, AB", status: "Called" },
  ],
  callLogs: [
    { id: "demo-log-1", campaignId: "demo-campaign-1", accountId: "demo-account-1", contactId: "demo-contact-1a", userId: "demo-user-admin", phoneType: "Direct", phoneNumber: "+1 204 555 0201", result: "Connected", note: "Reviewing two loader replacements before winter.", timestamp: "2026-07-09T15:30:00.000Z" },
    { id: "demo-log-2", campaignId: "demo-campaign-1", accountId: "demo-account-1", contactId: "demo-contact-1b", userId: "demo-user-bdr-1", phoneType: "Office", phoneNumber: "+1 204 555 0101", result: "Voicemail", note: "Left sample callback message.", timestamp: "2026-07-09T16:10:00.000Z" },
    { id: "demo-log-3", campaignId: "demo-campaign-1", accountId: "demo-account-2", contactId: "demo-contact-2a", userId: "demo-user-bdr-2", phoneType: "Mobile", phoneNumber: "+1 306 555 0301", result: "Connected", note: "Requested grader and loader availability.", timestamp: "2026-07-10T14:20:00.000Z" },
    { id: "demo-log-4", campaignId: "demo-campaign-2", accountId: "demo-account-4", contactId: "demo-contact-4a", userId: "demo-user-bdr-1", phoneType: "Direct", phoneNumber: "+1 780 555 0201", result: "Voicemail", note: "Try procurement again Tuesday.", timestamp: "2026-07-10T18:05:00.000Z" },
    { id: "demo-log-5", campaignId: "demo-campaign-2", accountId: "demo-account-5", contactId: "demo-contact-5a", userId: "demo-user-admin", phoneType: "Office", phoneNumber: "+1 867 555 0105", result: "Connected", note: "2027 fleet expansion has executive approval.", timestamp: "2026-07-11T16:35:00.000Z" },
    { id: "demo-log-6", campaignId: "demo-campaign-2", accountId: "demo-account-6", contactId: "demo-contact-6a", userId: "demo-user-bdr-2", phoneType: "Mobile", phoneNumber: "+1 780 555 0303", result: "Not connected", note: "No answer; retry next week.", timestamp: "2026-07-11T17:40:00.000Z" },
    { id: "demo-log-7", campaignId: "demo-campaign-4", accountId: "demo-account-9", contactId: "demo-contact-9a", userId: "demo-user-sales", phoneType: "Direct", phoneNumber: "+1 204 555 0209", result: "Connected", note: "Qualified compact-loader replacement.", timestamp: "2026-05-09T15:15:00.000Z" },
    { id: "demo-log-8", campaignId: "demo-campaign-4", accountId: "demo-account-10", contactId: "demo-contact-10a", userId: "demo-user-sales", phoneType: "Mobile", phoneNumber: "+1 403 555 0311", result: "Connected", note: "Requested product comparison.", timestamp: "2026-05-12T19:00:00.000Z" },
  ],
  followUpTasks: [
    { id: "demo-task-1", contactId: "demo-contact-1a", accountId: "demo-account-1", userId: "demo-user-sales", text: "Review loader replacement timing", due: "Today", status: "Open" },
    { id: "demo-task-2", contactId: "demo-contact-2a", accountId: "demo-account-2", userId: "demo-user-sme", text: "Prepare grader and loader comparison", due: "Tomorrow", status: "Open" },
    { id: "demo-task-3", contactId: "demo-contact-4a", accountId: "demo-account-4", userId: "demo-user-bdr-1", text: "Retry procurement contact", due: "Tuesday", status: "Open" },
    { id: "demo-task-4", contactId: "demo-contact-5a", accountId: "demo-account-5", userId: "demo-user-sales", text: "Schedule expansion discovery meeting", due: "Jul 16", status: "Open" },
    { id: "demo-task-5", contactId: "demo-contact-9a", accountId: "demo-account-9", userId: "demo-user-sme", text: "Send compact-loader application notes", due: "Completed", status: "Done" },
    { id: "demo-task-6", contactId: "demo-contact-10a", accountId: "demo-account-10", userId: "demo-user-sales", text: "Complete product comparison follow-up", due: "Completed", status: "Done" },
  ],
  salesQualifiedLeads: [
    { id: "demo-sql-1", campaignId: "demo-campaign-1", accountId: "demo-account-1", contactId: "demo-contact-1a", userId: "demo-user-admin", rank: "Silver", handoffNote: "Two loaders under review before winter; local sales follow-up requested.", createdAt: "2026-07-09T15:40:00.000Z" },
    { id: "demo-sql-2", campaignId: "demo-campaign-1", accountId: "demo-account-2", contactId: "demo-contact-2a", userId: "demo-user-bdr-2", rank: "Silver", handoffNote: "Fall roadbuilding projects require grader and loader availability.", createdAt: "2026-07-10T14:30:00.000Z" },
    { id: "demo-sql-3", campaignId: "demo-campaign-2", accountId: "demo-account-5", contactId: "demo-contact-5a", userId: "demo-user-admin", rank: "Gold", handoffNote: "Approved 2027 expansion; discovery meeting with local sales is next.", createdAt: "2026-07-11T16:45:00.000Z" },
    { id: "demo-sql-4", campaignId: "demo-campaign-4", accountId: "demo-account-9", contactId: "demo-contact-9a", userId: "demo-user-sales", rank: "Bronze", handoffNote: "Compact-loader replacement scoped and accepted by sales.", createdAt: "2026-05-09T15:30:00.000Z" },
  ],
};

export const demoUser = demoData.users[0];
