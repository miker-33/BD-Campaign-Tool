import { buildCampaignData } from "./fixtureFactory";
export const demoData = buildCampaignData("demo-", true);
export const demoUser = demoData.users[0];
