import CampaignApp from "../campaign-app";
import { demoData, demoUser } from "../lib/demoData";

export default function DemoPage() {
  return <CampaignApp currentUser={demoUser} initialData={demoData} demoMode exitPath="/demo/exit" />;
}
