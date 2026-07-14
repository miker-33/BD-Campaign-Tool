import CampaignApp from "../../campaign-app";
import { initializeDemoData } from "../../lib/demoData";
import { redirect } from "next/navigation";
import { DEMO_DASHBOARD_PATH, getDemoSession } from "../demo-session";

export const dynamic = "force-dynamic";

export default async function DemoDashboardPage() {
  const session = await getDemoSession(DEMO_DASHBOARD_PATH);

  if (!session) {
    redirect("/demo/start");
  }

  const demoData = initializeDemoData();
  const demoUser = demoData.users[0];

  return (
    <CampaignApp
      currentUser={demoUser}
      initialData={demoData}
      demoMode
      exitPath="/demo/exit"
    />
  );
}
