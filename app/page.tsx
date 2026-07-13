import { chatGPTSignInPath, chatGPTSignOutPath, getChatGPTUser } from "./chatgpt-auth";
import CampaignApp from "./campaign-app";

export const dynamic = "force-dynamic";

export default async function Home() {
  const authenticatedUser = await getChatGPTUser();

  if (!authenticatedUser) {
    return <main className="signin-page">
      <section className="signin-card">
        <div className="signin-brand"><span>ME</span><div><p className="eyebrow">Mammoth Equipment</p><h1>BD Campaign Tool</h1></div></div>
        <div className="signin-copy"><p className="eyebrow">Caller access</p><h2>Sign in to start calling</h2><p>Use your secure work identity to access campaigns, log activity and receive credit on the caller leaderboard.</p></div>
        <a className="signin-button" href={chatGPTSignInPath("/")}><span>↗</span> Continue with ChatGPT</a>
        <div className="identity-note"><strong>Built for work accounts</strong><p>This hosted version uses secure ChatGPT identity. Direct Microsoft Entra ID or Google Workspace sign-in can be added when your organization is ready to connect its tenant.</p></div>
        <p className="signin-footer">Authorized Mammoth Equipment callers only.</p>
      </section>
    </main>;
  }

  return <CampaignApp authenticatedUser={authenticatedUser} signOutPath={chatGPTSignOutPath("/")} />;
}
