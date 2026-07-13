export type CampaignStatus = "Draft" | "Pending Approval" | "Approved" | "Active" | "Completed";
export type CallResult = "Connected" | "Not connected" | "Voicemail" | "Skipped";
export type PhoneType = "Office" | "Direct" | "Mobile";
export type SqlRank = "Gold" | "Silver" | "Bronze";
export type UserRole = "Admin" | "BDR" | "Sales Rep" | "Product SME";

export type User = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
};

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

export type CampaignData = {
  users: User[];
  campaigns: Campaign[];
  accounts: Account[];
  contacts: Contact[];
  callLogs: CallLog[];
  followUpTasks: FollowUpTask[];
  salesQualifiedLeads: SalesQualifiedLead[];
};
