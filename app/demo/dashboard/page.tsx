import CampaignApp from "../../campaign-app";
import { demoData, demoUser } from "../../lib/demoData";
import { DEMO_DASHBOARD_PATH, getDemoSession } from "../demo-session";

export const dynamic = "force-dynamic";

export default async function DemoDashboardPage() {
  const session = await getDemoSession(DEMO_DASHBOARD_PATH);

  if (!session) {
    return (
      <main className="demo-session-required">
        <p className="eyebrow">Public demonstration</p>
        <h1>Start a demo session</h1>
        <p>Your demo session is missing or expired. Start again to load sample data safely.</p>
        <a href="/demo">Start Demo</a>
      </main>
    );
  }

  return (
    <CampaignApp
      currentUser={demoUser}
      initialData={demoData}
      demoMode
      exitPath="/demo/exit"
    />
  );
}
