import CampaignApp from "./campaign-app";
import { chatGPTSignOutPath, requireChatGPTUser } from "./chatgpt-auth";
import { productionData } from "./lib/sampleData";

export const dynamic = "force-dynamic";

export default async function Home() {
  const authenticatedUser = await requireChatGPTUser("/");
  const currentUser = productionData.users.find((user) =>
    user.email.toLowerCase() === authenticatedUser.email.toLowerCase() ||
    user.name.toLowerCase() === authenticatedUser.displayName.toLowerCase()
  ) ?? {
    id: `signed-in-${authenticatedUser.email.toLowerCase()}`,
    name: authenticatedUser.displayName,
    email: authenticatedUser.email,
    role: "User" as const,
  };

  return <CampaignApp currentUser={currentUser} initialData={productionData} signOutPath={chatGPTSignOutPath("/")} />;
}
