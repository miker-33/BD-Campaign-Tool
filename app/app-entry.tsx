import { headers } from "next/headers";
import CampaignApp, { type CampaignView } from "./campaign-app";
import { chatGPTSignOutPath, requireChatGPTUser } from "./chatgpt-auth";
import { productionServices, reviewServices } from "./lib/appServices";
import { reviewData, REVIEW_ADMIN_ID } from "./lib/reviewData";
import { runtimeConfigFromHeaders, validateRuntimeConfig } from "./lib/runtimeConfig";
import { productionData } from "./lib/sampleData";
import { withPersistedCampaigns } from "./lib/persistedCampaignData";

export default async function AppEntry({ pathname }: { pathname: string }) {
  const config = runtimeConfigFromHeaders(await headers());
  const configurationError = validateRuntimeConfig(config);
  if (configurationError) {
    return <main className="configuration-error"><h1>Application configuration error</h1><p>{configurationError}</p></main>;
  }

  if (config.mode === "review") {
    const route = reviewRoute(pathname);
    const reviewUser = reviewData.users.find((user) => user.id === REVIEW_ADMIN_ID)!;
    return (
      <CampaignApp
        currentUser={reviewUser}
        initialData={reviewData}
        initialView={route.view}
        initialCampaignId={route.campaignId}
        reviewMode
        services={reviewServices}
      />
    );
  }

  const authenticatedUser = await requireChatGPTUser(pathname);
  const currentUser = productionData.users.find((user) =>
    user.email.toLowerCase() === authenticatedUser.email.toLowerCase() ||
    user.name.toLowerCase() === authenticatedUser.displayName.toLowerCase()
  ) ?? {
    id: `signed-in-${authenticatedUser.email.toLowerCase()}`,
    name: authenticatedUser.displayName,
    email: authenticatedUser.email,
    role: "User" as const,
  };
  const productionCampaignData = await withPersistedCampaigns(productionData);
  return <CampaignApp currentUser={currentUser} initialData={productionCampaignData} initialView={reviewRoute(pathname).view} signOutPath={chatGPTSignOutPath(pathname)} services={productionServices} />;
}

function reviewRoute(pathname: string): { view: CampaignView; campaignId?: string } {
  const segments = pathname.split("/").filter(Boolean);
  if (segments[0] === "campaigns" && segments[1]) {
    const leaf = segments[2];
    const view: CampaignView = leaf === "accounts-contacts" ? "campaignContacts" : leaf === "calling" ? "calling" : leaf === "tasks" ? "tasks" : leaf === "updates" ? "updates" : leaf === "reports" ? "dashboard" : "overview";
    return { view, campaignId: segments[1] };
  }
  const viewByRoute: Record<string, CampaignView> = {
    dashboard: "dashboard", campaigns: "campaigns", accounts: "accounts", contacts: "contacts",
    tasks: "tasks", callbacks: "callbacks", reports: "dashboard", training: "training",
  };
  return { view: viewByRoute[segments[0] ?? ""] ?? "campaigns" };
}
