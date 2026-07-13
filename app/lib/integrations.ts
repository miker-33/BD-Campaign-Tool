import type { Account, CallLog, Contact } from "./campaignTypes";

export function createTelLink(phone: string) {
  // Future VoIP integration: replace this tel link with a RingCentral click-to-call API action.
  return `tel:${phone.replace(/[^+\d]/g, "")}`;
}

export function exportCampaignCsv() {
  // Future Salesforce integration: export/import CSV data here, then replace with Salesforce sync.
  window.alert("CSV export placeholder: this is where campaign/contact export will go.");
}

export function buildContactSummary(
  contact: Contact,
  account: Account,
  history: CallLog[],
) {
  // Future AI integration: send contact, account, and history context to an AI summary service.
  const lastTouch = history[0]
    ? ` Last touch was ${history[0].result.toLowerCase()} with note: "${history[0].note || "No note"}."`
    : " No previous touch is logged for this contact.";

  return `${contact.firstName} ${contact.lastName} is the ${contact.title} at ${account.name}, a ${account.industry.toLowerCase()} account. Account notes suggest a practical operations conversation around uptime, replacement timing, and service responsiveness.${lastTouch}`;
}
