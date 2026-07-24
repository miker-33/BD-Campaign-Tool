export type CampaignStatus = "Draft" | "Pending Approval" | "Approved" | "Active" | "Completed";
export type ParticipationType = "Owner" | "Caller" | "Follow-up Assignee" | "Local Sales Representative" | "Product SME";
export type CallResult = "Connected" | "Not connected" | "Voicemail" | "Skipped" | "Unavailable" | "Invalid number";
export type CallStatus = "Not Started" | "Connected" | "Not Connected" | "Voicemail" | "Callback" | "Invalid";
export type PhoneType = "Office" | "Direct" | "Mobile" | "Other";
export type SqlRank = "Gold" | "Silver" | "Bronze";
export type UserRole = "System Admin" | "User";
export type SyncStatus = "Local Only" | "Ready to Sync" | "Synced" | "Possible Duplicate" | "Conflict" | "Do Not Sync" | "Not Connected";
export type ContactSource = "Salesforce" | "Manually Added" | "CSV Import" | "ZoomInfo" | "Campaign Research" | "Referral" | "Other";
export type TaskStatus = "Open" | "In Progress" | "Completed" | "Cancelled";
export type TaskPriority = "High" | "Medium" | "Low";
export type TaskType = "Send product information" | "Send pricing" | "Prepare quote" | "Book meeting" | "Schedule site visit" | "Review technical requirements" | "Contact customer" | "Provide application recommendation" | "Follow up on trial" | "Verify Account information" | "Verify Contact information" | "Other";
export type CallbackStatus = "Scheduled" | "Available to Call" | "Completed" | "Rescheduled" | "Cancelled";
export type UpdateCategory = "General Update" | "Product Information" | "SME Answer" | "Calling Guidance" | "Pricing" | "Objection Handling" | "Question" | "Account Update";

export type User = { id: string; name: string; email: string; role: UserRole };

export type CampaignParticipant = {
  id: string; userId: string; campaignId: string; participationType: ParticipationType;
  canReceiveSqls: boolean; canReceiveTasks: boolean; canAssignAccounts: boolean;
  canAssignContacts: boolean; includedInCallerLeaderboard: boolean; active: boolean;
};

export type ProductSme = {
  name: string; title: string; phone: string; email: string; availability: string;
  preferredContactMethod: "Email" | "Phone" | "Teams"; notes: string;
};

export type Campaign = {
  id: string; name: string; targetMarket: string; status: CampaignStatus;
  expectedStartDate: string; startDate?: string; ownerId: string; launchNotes: string;
  locked: boolean; accountIds: string[]; contactIds?: string[]; goal: string; summary: string; script: string[];
  keyQuestions: string[]; qualificationCriteria: string[]; handoffInstructions: string[];
  productSme?: ProductSme; lastViewedUpdateAt?: string; description?: string;
  division?: "Mammoth" | "Lynx" | "Stallion" | "Other"; productFocus?: string;
  targetCustomer?: string; endDate?: string; createdBy?: string; createdAt?: string;
  accountCount?: number; contactCount?: number;
};

export type Account = {
  id: string; salesforceAccountId?: string; name: string; parentAccountId?: string;
  ownerId: string; accountType: string; industry: string; phone?: string; website?: string;
  billingStreet: string; billingCity: string; billingProvince: string; billingPostalCode: string; billingCountry: string;
  shippingStreet: string; shippingCity: string; shippingProvince: string; shippingPostalCode: string; shippingCountry: string;
  description: string; accountSource: string; createdBy: string; createdAt: string; updatedAt: string;
  lastVerifiedAt?: string; salesforceSyncStatus: SyncStatus; lastSalesforceSyncAt?: string;
  status: "Not started" | "In progress" | "Connected" | "Complete"; history: string[];
};

export type Contact = {
  id: string; salesforceContactId?: string; accountId: string; firstName: string; middleName?: string;
  lastName: string; salutation?: string; title: string; department?: string; email: string; secondaryEmail?: string;
  officePhone?: string; officeExtension?: string; directPhone?: string; mobilePhone?: string; otherPhone?: string;
  mailingStreet: string; mailingCity: string; mailingProvince: string; mailingPostalCode: string; mailingCountry: string;
  ownerId: string; leadSource: string; description: string; doNotCall: boolean; emailOptOut: boolean;
  status: "New" | "Called" | "Connected" | "Voicemail" | "Skipped" | "Unavailable";
  contactSource: ContactSource; createdBy: string; createdAt: string; updatedAt: string; lastVerifiedAt?: string;
  salesforceSyncStatus: SyncStatus; lastSalesforceSyncAt?: string; possibleDuplicateOfId?: string;
};

export type CallLog = {
  id: string; campaignId: string; accountId: string; contactId: string; userId: string;
  phoneType: PhoneType; phoneNumber: string; result: CallResult; note: string; timestamp: string;
};

export type FollowUpTask = {
  id: string; title: string; description: string; taskType: TaskType; assignedUserId: string; createdByUserId: string;
  campaignId: string; accountId?: string; contactId?: string; sqlId?: string; callLogId?: string;
  priority: TaskPriority; dueDate: string; status: TaskStatus; completedAt?: string; completionNotes?: string;
  createdAt: string; updatedAt: string; taskLocation: "Local App" | "Salesforce";
  salesforceTaskId?: string; salesforceSyncStatus: SyncStatus; lastSalesforceSyncAt?: string;
};

export type ScheduledCallback = {
  id: string; campaignId: string; accountId: string; contactId: string; assignedCallerId: string;
  createdByUserId: string; callLogId?: string; callbackDate: string; callbackTime?: string;
  phoneType: PhoneType; phoneNumber: string; reason: string; previousCallResult: CallResult;
  previousCallNotes: string; status: CallbackStatus; createdAt: string; updatedAt: string; completedAt?: string;
};

export type SalesQualifiedLead = {
  id: string; campaignId: string; accountId: string; contactId: string; createdByUserId: string;
  assignedUserId: string; opportunityNeed?: string; relevantProduct?: string; currentSupplier?: string;
  timing?: string; agreedNextStep?: string; rank: SqlRank; status?: string; additionalNotes: string; requiredTaskId?: string; createdAt: string;
};

export type CampaignContactState = {
  id: string; campaignId: string; contactId: string; callStatus: CallStatus;
  callbackRequired: boolean; updatedAt: string;
};

export type AuditSource = "Campaign Grid" | "Bulk Assignment" | "Calling Screen" | "Import" | "System Update";
export type AuditEvent = {
  id: string; campaignId: string; accountId: string; contactId?: string; fieldChanged: string;
  previousValue: string; newValue: string; userId: string; timestamp: string; source: AuditSource;
  bulkOperationId?: string;
};

export type CampaignUpdate = {
  id: string; campaignId: string; title: string; message: string; authorUserId: string;
  createdAt: string; category: UpdateCategory; pinned: boolean; editedAt?: string;
};

export type RecordAssignment = {
  id: string; campaignId: string; recordType: "Account" | "Contact" | "SQL" | "Task" | "Scheduled Callback";
  recordId: string; userId: string; assignedAt: string; assignedByUserId: string;
};

export type CampaignData = {
  users: User[]; campaigns: Campaign[]; participants: CampaignParticipant[]; accounts: Account[];
  contacts: Contact[]; callLogs: CallLog[]; followUpTasks: FollowUpTask[];
  scheduledCallbacks: ScheduledCallback[]; salesQualifiedLeads: SalesQualifiedLead[];
  campaignUpdates: CampaignUpdate[]; assignments: RecordAssignment[];
  campaignContactStates: CampaignContactState[]; auditEvents: AuditEvent[];
};

export function contactName(contact: Contact) {
  return [contact.salutation, contact.firstName, contact.middleName, contact.lastName].filter(Boolean).join(" ");
}
