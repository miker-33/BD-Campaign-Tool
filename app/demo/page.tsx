import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import CampaignApp from "../campaign-app";
import { demoData, demoUser } from "../lib/demoData";
import { DEMO_SESSION_COOKIE } from "./demo-session";

export const dynamic = "force-dynamic";

export default async function DemoPage() {
  const cookieStore = await cookies();
  if (!cookieStore.get(DEMO_SESSION_COOKIE)) redirect("/demo/session");

  return <CampaignApp currentUser={demoUser} initialData={demoData} demoMode exitPath="/demo/exit" />;
}
