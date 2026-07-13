import type { Account, Contact, FollowUpTask, SyncStatus } from "./campaignTypes";

export const salesforceFieldMap = {
  account: { id: "Id", name: "Name", ownerId: "OwnerId", industry: "Industry", phone: "Phone", website: "Website", billingStreet: "BillingStreet", billingCity: "BillingCity", billingProvince: "BillingState", billingPostalCode: "BillingPostalCode", billingCountry: "BillingCountry" },
  contact: { id: "Id", accountId: "AccountId", firstName: "FirstName", lastName: "LastName", title: "Title", email: "Email", officePhone: "Phone", mobilePhone: "MobilePhone", mailingStreet: "MailingStreet", mailingCity: "MailingCity", mailingProvince: "MailingState", mailingPostalCode: "MailingPostalCode", mailingCountry: "MailingCountry" },
} as const;

export interface SalesforceGateway {
  importAccounts(): Promise<Account[]>;
  importContacts(): Promise<Contact[]>;
  findPossibleDuplicates(contacts: Contact[], accounts: Account[]): Array<{ contactId: string; possibleMatchId: string; reason: string }>;
  pushContact(contact: Contact): Promise<never>;
  pushTask(task: FollowUpTask): Promise<never>;
  updateSyncStatus(recordId: string, status: SyncStatus): Promise<never>;
}

function normalizedPhone(value?: string) { return value?.replace(/\D/g, "") || ""; }

export const localSalesforcePreparation: SalesforceGateway = {
  async importAccounts() { return []; },
  async importContacts() { return []; },
  findPossibleDuplicates(contacts) {
    const matches: Array<{ contactId: string; possibleMatchId: string; reason: string }> = [];
    contacts.forEach((contact, index) => contacts.slice(index + 1).forEach((candidate) => {
      const reason = contact.salesforceContactId && contact.salesforceContactId === candidate.salesforceContactId ? "Salesforce ID" :
        contact.email.toLowerCase() === candidate.email.toLowerCase() ? "Email" :
        normalizedPhone(contact.mobilePhone) && normalizedPhone(contact.mobilePhone) === normalizedPhone(candidate.mobilePhone) ? "Mobile phone" :
        normalizedPhone(contact.directPhone) && normalizedPhone(contact.directPhone) === normalizedPhone(candidate.directPhone) ? "Direct phone" :
        contact.accountId === candidate.accountId && contact.firstName.toLowerCase() === candidate.firstName.toLowerCase() && contact.lastName.toLowerCase() === candidate.lastName.toLowerCase() ? "Account and contact name" : "";
      if (reason) matches.push({ contactId: contact.id, possibleMatchId: candidate.id, reason });
    }));
    return matches;
  },
  async pushContact() { throw new Error("Salesforce is not connected in Phase 1."); },
  async pushTask() { throw new Error("Salesforce is not connected in Phase 1."); },
  async updateSyncStatus() { throw new Error("Salesforce is not connected in Phase 1."); },
};
