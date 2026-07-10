export type CampaignStatus = "Draft" | "Pending Approval" | "Approved" | "Active" | "Completed";
export type CallResult = "Connected" | "Not connected" | "Voicemail" | "Skipped";
export type PhoneType = "Office" | "Direct" | "Mobile";
export type SqlRank = "Gold" | "Silver" | "Bronze";

export type User = { id: string; name: string; role: "Admin" | "BDR" };

export type Campaign = {
  id: string;
  name: string;
  targetMarket: string;
  status: CampaignStatus;
  expectedStartDate: string;
  startDate?: string;
  ownerId: string;
  launchNotes: string;
  locked: boolean;
  accountIds: string[];
  goal: string;
  summary: string;
  script: string[];
  keyQuestions: string[];
  qualificationCriteria: string[];
  handoffInstructions: string[];
};

export type Account = {
  id: string;
  name: string;
  market: string;
  size: string;
  status: "Not started" | "In progress" | "Connected" | "Complete";
  notes: string;
  history: string[];
};

export type Contact = {
  id: string;
  accountId: string;
  name: string;
  title: string;
  officePhone?: string;
  officeExtension?: string;
  directPhone?: string;
  mobilePhone?: string;
  email: string;
  location: string;
  status: "New" | "Called" | "Connected" | "Voicemail" | "Skipped";
};

export type CallLog = {
  id: string;
  campaignId: string;
  accountId: string;
  contactId: string;
  userId: string;
  phoneType: PhoneType;
  phoneNumber: string;
  result: CallResult;
  note: string;
  timestamp: string;
};

export type FollowUpTask = {
  id: string; contactId: string; accountId: string; userId: string;
  text: string; due: string; status: "Open" | "Done";
};

export type SalesQualifiedLead = {
  id: string; campaignId: string; accountId: string; contactId: string; userId: string;
  rank: SqlRank; handoffNote: string; createdAt: string;
};

export const users: User[] = [
  { id: "user-1", name: "Michael Reimer", role: "Admin" },
  { id: "user-2", name: "Avery Chen", role: "BDR" },
  { id: "user-3", name: "Nina Patel", role: "Admin" },
];

const campaignPlaybook = {
  goal: "12 SQLs",
  summary: "Identify operators planning equipment purchases, maintenance upgrades, or fleet expansion in the next two quarters.",
  script: [
    "Hi, this is Michael with Mammoth Equipment. I am calling about heavy equipment support for operations in your area.",
    "We are speaking with operations leaders planning fleet changes, uptime improvements, or replacement purchases this year.",
    "Would it make sense to ask two quick questions and see whether a sales follow-up is useful?",
  ],
  keyQuestions: ["Are you planning fleet additions or replacements in the next 6 months?", "What equipment categories are highest priority?", "Who is involved in vendor selection?"],
  qualificationCriteria: ["Relevant fleet or upcoming equipment need.", "Identifiable timing, budget pressure, or decision process.", "Agrees to a follow-up or asks for pricing, specs, or availability."],
  handoffInstructions: ["Create an SQL with Gold, Silver, or Bronze rank.", "Include need, timing, current equipment, and requested next action."],
};

export const campaigns: Campaign[] = [
  { id: "campaign-1", name: "Quarry Fleet Expansion", targetMarket: "Western Canadian aggregate and mining operators", status: "Active", expectedStartDate: "2026-07-08", startDate: "2026-07-08", ownerId: "user-3", launchNotes: "Approved. Prioritize operations and fleet leaders.", locked: false, accountIds: ["account-1", "account-2", "account-3", "account-4"], ...campaignPlaybook },
  { id: "campaign-2", name: "Fall Roadbuilding Readiness", targetMarket: "Prairie roadbuilding and civil contractors", status: "Pending Approval", expectedStartDate: "2026-07-20", ownerId: "user-1", launchNotes: "Waiting on final territory review and sales coverage confirmation.", locked: true, accountIds: ["account-2", "account-4"], ...campaignPlaybook },
  { id: "campaign-3", name: "Northern Service Outreach", targetMarket: "Northern mining and remote-site operators", status: "Draft", expectedStartDate: "2026-08-05", ownerId: "user-3", launchNotes: "Contact list is still being validated.", locked: true, accountIds: ["account-3"], ...campaignPlaybook },
  { id: "campaign-4", name: "Spring Compact Equipment", targetMarket: "Manitoba owner-operators and landscapers", status: "Completed", expectedStartDate: "2026-03-02", startDate: "2026-03-02", ownerId: "user-1", launchNotes: "Campaign closed and handed to sales.", locked: true, accountIds: ["account-4"], ...campaignPlaybook },
];

export const accounts: Account[] = [
  { id: "account-1", name: "Prairie Ridge Aggregates", market: "Aggregate production", size: "85 employees", status: "In progress", notes: "Runs two gravel pits and is expanding crushing capacity. Prior calls mentioned downtime on older loaders.", history: ["Jul 8 — Account assigned to Michael.", "Jul 9 — Fleet coordinator voicemail; retry this week."] },
  { id: "account-2", name: "Northline Civil Works", market: "Roadbuilding and civil construction", size: "140 employees", status: "Connected", notes: "Seasonal operator with a mixed fleet. Usually evaluates vendors before spring project starts.", history: ["Jul 9 — President requested wheel-loader availability.", "Jul 9 — Spec sheet follow-up created."] },
  { id: "account-3", name: "Iron Valley Mining Services", market: "Mining services", size: "220 employees", status: "In progress", notes: "Maintains multiple haulage contracts. Interested in availability, service response time, and financing.", history: ["Jul 9 — Voicemail left with procurement."] },
  { id: "account-4", name: "Summit Earthworks", market: "Earthmoving", size: "63 employees", status: "Not started", notes: "Owner-led contractor. Recent posts show new subdivision work and compact-equipment demand.", history: ["No account activity yet."] },
];

export const contacts: Contact[] = [
  { id: "contact-1", accountId: "account-1", name: "Graham Ellis", title: "Operations Manager", officePhone: "+1 204 555 0134", officeExtension: "224", directPhone: "+1 204 555 0198", mobilePhone: "+1 204 555 0102", email: "graham.ellis@example.com", location: "Brandon, MB", status: "New" },
  { id: "contact-2", accountId: "account-1", name: "Maya Brooks", title: "Fleet Coordinator", officePhone: "+1 204 555 0134", officeExtension: "118", mobilePhone: "+1 204 555 0188", email: "maya.brooks@example.com", location: "Portage la Prairie, MB", status: "Voicemail" },
  { id: "contact-7", accountId: "account-1", name: "Owen Price", title: "Maintenance Superintendent", directPhone: "+1 204 555 0147", email: "owen.price@example.com", location: "Brandon, MB", status: "New" },
  { id: "contact-3", accountId: "account-2", name: "Trevor Lane", title: "President", officePhone: "+1 306 555 0191", mobilePhone: "+1 306 555 0110", email: "trevor.lane@example.com", location: "Regina, SK", status: "Connected" },
  { id: "contact-6", accountId: "account-2", name: "Sofia Martin", title: "Equipment Manager", officePhone: "+1 306 555 0129", officeExtension: "41", directPhone: "+1 306 555 0156", email: "sofia.martin@example.com", location: "Saskatoon, SK", status: "New" },
  { id: "contact-4", accountId: "account-3", name: "Dana Wolfe", title: "Procurement Lead", directPhone: "+1 780 555 0166", mobilePhone: "+1 780 555 0133", email: "dana.wolfe@example.com", location: "Edmonton, AB", status: "Voicemail" },
  { id: "contact-8", accountId: "account-3", name: "Riley Singh", title: "Site Manager", email: "riley.singh@example.com", location: "Fort McMurray, AB", status: "New" },
  { id: "contact-5", accountId: "account-4", name: "Liam Foster", title: "Owner", mobilePhone: "+1 403 555 0177", email: "liam.foster@example.com", location: "Calgary, AB", status: "New" },
];

export const callLogs: CallLog[] = [
  { id: "log-1", campaignId: "campaign-1", accountId: "account-2", contactId: "contact-3", userId: "user-2", phoneType: "Office", phoneNumber: "+1 306 555 0191", result: "Connected", note: "Asked for wheel-loader availability before September.", timestamp: "2026-07-09T16:30:00.000Z" },
  { id: "log-2", campaignId: "campaign-1", accountId: "account-3", contactId: "contact-4", userId: "user-1", phoneType: "Direct", phoneNumber: "+1 780 555 0166", result: "Voicemail", note: "Left a short message with callback number.", timestamp: "2026-07-09T17:05:00.000Z" },
  { id: "log-3", campaignId: "campaign-1", accountId: "account-1", contactId: "contact-2", userId: "user-1", phoneType: "Mobile", phoneNumber: "+1 204 555 0188", result: "Voicemail", note: "Retry later this week.", timestamp: "2026-07-09T18:15:00.000Z" },
];

export const followUpTasks: FollowUpTask[] = [{ id: "task-1", contactId: "contact-3", accountId: "account-2", userId: "user-2", text: "Send loader spec sheet", due: "Tomorrow", status: "Open" }];
export const salesQualifiedLeads: SalesQualifiedLead[] = [{ id: "sql-1", campaignId: "campaign-1", accountId: "account-2", contactId: "contact-3", userId: "user-2", rank: "Silver", handoffNote: "Interested in wheel loader availability before September.", createdAt: "2026-07-09T16:35:00.000Z" }];
