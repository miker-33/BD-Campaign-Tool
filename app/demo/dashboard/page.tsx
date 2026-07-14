import CampaignApp from "../../campaign-app";
import { initializeDemoData } from "../../lib/demoData";
import { redirect } from "next/navigation";
import DemoRetryButton from "../demo-retry-button";
import { DEMO_DASHBOARD_PATH, getDemoSessionValidation } from "../demo-session";

export const dynamic = "force-dynamic";

export default async function DemoDashboardPage() {
  const validation = await getDemoSessionValidation(DEMO_DASHBOARD_PATH);

  if (!validation.valid) {
    if (validation.recoveryAttempted) {
      return <DemoSessionUnavailable />;
    }
    redirect("/demo?restart=1");
  }

  const demoData = initializeDemoData();
  const demoUser = demoData.users.find((user) => user.id === validation.session.userId);
  if (!demoUser) {
    if (validation.recoveryAttempted) return <DemoSessionUnavailable />;
    redirect("/demo?restart=1");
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

function DemoSessionUnavailable() {
  return (
    <main className="demo-session-required">
      <p className="eyebrow">Public demonstration</p>
      <h1>Demo session unavailable</h1>
      <p>The demo could not establish a secure session. Please try once more.</p>
      <DemoRetryButton />
    </main>
  );
}
