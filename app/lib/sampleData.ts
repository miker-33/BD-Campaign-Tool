export type CallResult = "Connected" | "Not connected" | "Voicemail" | "Skipped";
export type SqlRank = "Gold" | "Silver" | "Bronze";

export type User = {
  id: string;
  name: string;
  role: string;
};

export type Account = {
  id: string;
  name: string;
  market: string;
  size: string;
  notes: string;
};

export type Contact = {
  id: string;
  accountId: string;
  name: string;
  title: string;
  phone: string;
  email: string;
  location: string;
  status: string;
};

export type CallLog = {
  id: string;
  campaignId: string;
  contactId: string;
  userId: string;
  result: CallResult;
  note: string;
  timestamp: string;
};

export type FollowUpTask = {
  id: string;
  contactId: string;
  accountId: string;
  userId: string;
  text: string;
  due: string;
  status: "Open" | "Done";
};

export type SalesQualifiedLead = {
  id: string;
  campaignId: string;
  accountId: string;
  contactId: string;
  userId: string;
  rank: SqlRank;
  handoffNote: string;
  createdAt: string;
};

export const users: User[] = [
  { id: "user-1", name: "Michael Reimer", role: "BDR" },
  { id: "user-2", name: "Avery Chen", role: "BDR" },
  { id: "user-3", name: "Nina Patel", role: "Sales Manager" },
];

export const activeCampaign = {
  id: "campaign-1",
  name: "Quarry Fleet Expansion",
  targetMarket: "Western Canadian aggregate, mining, and heavy equipment operators",
  goal: "12 SQLs",
  summary:
    "Identify operators planning equipment purchases, maintenance upgrades, or fleet expansion in the next two quarters.",
  script: [
    "Hi, this is Michael with Mammoth Equipment. I am calling about heavy equipment support for aggregate and mining operations in your area.",
    "We are speaking with operations leaders who are planning fleet changes, uptime improvements, or replacement purchases this year.",
    "Would it make sense to ask two quick questions and see whether a follow-up with our sales team is useful?",
  ],
  keyQuestions: [
    "Are you planning any fleet additions or replacements in the next 6 months?",
    "What equipment categories are highest priority right now?",
    "Who is involved in vendor selection or purchase approval?",
    "What timing would make a sales follow-up helpful instead of annoying?",
  ],
  qualificationCriteria: [
    "Has a relevant fleet or upcoming equipment need.",
    "Can identify timing, budget pressure, or decision process.",
    "Agrees to a follow-up or asks for pricing, specs, or availability.",
  ],
  handoffInstructions: [
    "Create an SQL with Gold, Silver, or Bronze rank.",
    "Include need, timing, current equipment, and next requested action.",
    "Gold SQLs should be contacted by sales within one business day.",
  ],
};

export const accounts: Account[] = [
  {
    id: "account-1",
    name: "Prairie Ridge Aggregates",
    market: "Aggregate production",
    size: "85 employees",
    notes:
      "Runs two gravel pits and has been expanding crushing capacity. Prior calls mentioned high downtime on older loaders.",
  },
  {
    id: "account-2",
    name: "Northline Civil Works",
    market: "Roadbuilding and civil construction",
    size: "140 employees",
    notes:
      "Seasonal construction operator with a mixed fleet. Usually evaluates vendors before spring project starts.",
  },
  {
    id: "account-3",
    name: "Iron Valley Mining Services",
    market: "Mining services",
    size: "220 employees",
    notes:
      "Maintains multiple haulage contracts. Interested in availability, service response time, and financing options.",
  },
  {
    id: "account-4",
    name: "Summit Earthworks",
    market: "Earthmoving",
    size: "63 employees",
    notes:
      "Owner-led contractor. Recent website posts show new subdivision work and demand for compact equipment.",
  },
];

export const contacts: Contact[] = [
  {
    id: "contact-1",
    accountId: "account-1",
    name: "Graham Ellis",
    title: "Operations Manager",
    phone: "+1-204-555-0134",
    email: "graham.ellis@example.com",
    location: "Brandon, MB",
    status: "New",
  },
  {
    id: "contact-2",
    accountId: "account-1",
    name: "Maya Brooks",
    title: "Fleet Coordinator",
    phone: "+1-204-555-0188",
    email: "maya.brooks@example.com",
    location: "Portage la Prairie, MB",
    status: "New",
  },
  {
    id: "contact-3",
    accountId: "account-2",
    name: "Trevor Lane",
    title: "President",
    phone: "+1-306-555-0191",
    email: "trevor.lane@example.com",
    location: "Regina, SK",
    status: "New",
  },
  {
    id: "contact-4",
    accountId: "account-3",
    name: "Dana Wolfe",
    title: "Procurement Lead",
    phone: "+1-780-555-0166",
    email: "dana.wolfe@example.com",
    location: "Edmonton, AB",
    status: "New",
  },
  {
    id: "contact-5",
    accountId: "account-4",
    name: "Liam Foster",
    title: "Owner",
    phone: "+1-403-555-0177",
    email: "liam.foster@example.com",
    location: "Calgary, AB",
    status: "New",
  },
  {
    id: "contact-6",
    accountId: "account-2",
    name: "Sofia Martin",
    title: "Equipment Manager",
    phone: "+1-306-555-0129",
    email: "sofia.martin@example.com",
    location: "Saskatoon, SK",
    status: "New",
  },
];

export const callLogs: CallLog[] = [
  {
    id: "log-1",
    campaignId: "campaign-1",
    contactId: "contact-3",
    userId: "user-2",
    result: "Connected",
    note: "Trevor asked for availability on wheel loaders before September.",
    timestamp: "2026-07-09T16:30:00.000Z",
  },
  {
    id: "log-2",
    campaignId: "campaign-1",
    contactId: "contact-4",
    userId: "user-1",
    result: "Voicemail",
    note: "Left a short message with callback number.",
    timestamp: "2026-07-09T17:05:00.000Z",
  },
];

export const followUpTasks: FollowUpTask[] = [
  {
    id: "task-1",
    contactId: "contact-3",
    accountId: "account-2",
    userId: "user-2",
    text: "Send loader spec sheet",
    due: "Tomorrow",
    status: "Open",
  },
];

export const salesQualifiedLeads: SalesQualifiedLead[] = [
  {
    id: "sql-1",
    campaignId: "campaign-1",
    accountId: "account-2",
    contactId: "contact-3",
    userId: "user-2",
    rank: "Silver",
    handoffNote:
      "Interested in wheel loader availability before September. Sales should follow up with options and lead times.",
    createdAt: "2026-07-09T16:35:00.000Z",
  },
];
