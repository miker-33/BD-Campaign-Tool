import { buildCampaignData } from "./fixtureFactory";
import type { CampaignData } from "./campaignTypes";

let initializedDemoData: CampaignData | undefined;

export function initializeDemoData(): CampaignData {
  initializedDemoData ??= buildCampaignData("demo-", true);
  return initializedDemoData;
}

export const demoData = initializeDemoData();
export const demoUser = demoData.users[0];
