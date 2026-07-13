"use client";

import { useEffect, useMemo, useState } from "react";
import type {
  Account,
  CallLog,
  CallResult,
  Campaign,
  CampaignData,
  CampaignStatus,
  Contact,
  FollowUpTask,
  PhoneType,
  SalesQualifiedLead,
  SqlRank,
  User,
} from "./lib/campaignTypes";
import { createTelLink } from "./lib/integrations";

type View = "campaigns" | "accounts" | "contacts" | "tasks" | "training" | "overview" | "calling" | "dashboard";
type LeaderboardEntry = User & { calls: number; connects: number; sqls: number; points: number };
const resultPoints: Record<CallResult, number> = { Connected: 4, "Not connected": 1, Voicemail: 2, Skipped: 0 };
const sqlRankPoints: Record<SqlRank, number> = { Gold: 15, Silver: 10, Bronze: 5 };
const DEMO_SESSION_STORAGE_KEY = "bd_demo_session";

function phoneOptions(contact: Contact) {
  return [
    contact.officePhone && { type: "Office" as PhoneType, number: contact.officePhone, extension: contact.officeExtension },
    contact.directPhone && { type: "Direct" as PhoneType, number: contact.directPhone },
    contact.mobilePhone && { type: "Mobile" as PhoneType, number: contact.mobilePhone },
  ].filter(Boolean) as { type: PhoneType; number: string; extension?: string }[];
}

function isReady(campaign: Campaign) {
  return (campaign.status === "Approved" || campaign.status === "Active") && !campaign.locked;
}

function buildLeaderboard(callLogs: CallLog[], sqls: SalesQualifiedLead[], callers: User[], campaignId?: string): LeaderboardEntry[] {
  const logsInScope = campaignId ? callLogs.filter((log) => log.campaignId === campaignId) : callLogs;
  const sqlsInScope = campaignId ? sqls.filter((sql) => sql.campaignId === campaignId) : sqls;
  return callers.map((user) => {
    const logs = logsInScope.filter((log) => log.userId === user.id);
    const userSqls = sqlsInScope.filter((sql) => sql.userId === user.id);
    return {
      ...user,
      calls: logs.filter((log) => log.result !== "Skipped").length,
      connects: logs.filter((log) => log.result === "Connected").length,
      sqls: userSqls.length,
      points: logs.reduce((sum, log) => sum + resultPoints[log.result], 0) + userSqls.reduce((sum, sql) => sum + sqlRankPoints[sql.rank], 0),
    };
  }).sort((a, b) => b.points - a.points || b.sqls - a.sqls || b.calls - a.calls);
}

export default function CampaignApp({ currentUser, initialData, demoMode = false, exitPath = "/demo/exit", signOutPath }: { currentUser: User; initialData: CampaignData; demoMode?: boolean; exitPath?: string; signOutPath?: string }) {
  const { accounts, contacts, users } = initialData;
  const callers = users.some((user) => user.id === currentUser.id) ? users : [currentUser, ...users];
  const [campaigns, setCampaigns] = useState(initialData.campaigns);
  const [selectedCampaignId, setSelectedCampaignId] = useState(initialData.campaigns[0].id);
  const [view, setView] = useState<View>("campaigns");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [callLogs, setCallLogs] = useState<CallLog[]>(initialData.callLogs);
  const [tasks, setTasks] = useState<FollowUpTask[]>(initialData.followUpTasks);
  const [sqls, setSqls] = useState<SalesQualifiedLead[]>(initialData.salesQualifiedLeads);
  const [simulationNotice, setSimulationNotice] = useState("");
  const [accountIndex, setAccountIndex] = useState(0);
  const [selectedContactId, setSelectedContactId] = useState("");
  const [selectedPhoneType, setSelectedPhoneType] = useState<PhoneType>("Office");
  const [note, setNote] = useState("");
  const [taskText, setTaskText] = useState("");
  const [sqlRank, setSqlRank] = useState<SqlRank>("Silver");

  useEffect(() => {
    if (!demoMode || window.sessionStorage.getItem(DEMO_SESSION_STORAGE_KEY)) return;
    window.sessionStorage.setItem(DEMO_SESSION_STORAGE_KEY, window.crypto.randomUUID());
  }, [demoMode]);

  const campaign = campaigns.find((item) => item.id === selectedCampaignId) ?? campaigns[0];
  const campaignAccounts = campaign.accountIds.map((id) => accounts.find((account) => account.id === id)).filter(Boolean) as typeof accounts;
  const activeAccount = campaignAccounts[accountIndex % Math.max(campaignAccounts.length, 1)];
  const accountContacts = activeAccount ? contacts.filter((contact) => contact.accountId === activeAccount.id) : [];
  const activeContact = accountContacts.find((contact) => contact.id === selectedContactId) ?? accountContacts[0];
  const options = activeContact ? phoneOptions(activeContact) : [];
  const selectedPhone = options.find((option) => option.type === selectedPhoneType) ?? options[0];
  const contactHistory = activeContact ? callLogs.filter((log) => log.contactId === activeContact.id).sort((a, b) => b.timestamp.localeCompare(a.timestamp)) : [];

  const metrics = useMemo(() => {
    const campaignLogs = callLogs.filter((log) => log.campaignId === campaign.id);
    const callsByUser = buildLeaderboard(callLogs, sqls, callers, campaign.id);
    return { completed: campaignLogs.filter((log) => log.result !== "Skipped").length, connects: campaignLogs.filter((log) => log.result === "Connected").length, voicemails: campaignLogs.filter((log) => log.result === "Voicemail").length, sqlCount: sqls.filter((sql) => sql.campaignId === campaign.id).length, callsByUser };
  }, [callLogs, sqls, campaign.id]);
  const overallLeaderboard = useMemo(() => buildLeaderboard(callLogs, sqls, callers), [callLogs, sqls]);

  function openCampaign(next: Campaign) {
    setSelectedCampaignId(next.id);
    setAccountIndex(0);
    setSelectedContactId("");
    setNotice(isReady(next) ? "" : "This campaign is not ready to start yet. Please check the launch notes or start date.");
    setView("overview");
  }

  function startCalling() {
    if (!isReady(campaign)) {
      setNotice("This campaign is not ready to start yet. Please check the launch notes or start date.");
      return;
    }
    setNotice("");
    setView("calling");
  }

  function updateCampaign(id: string, update: Partial<Campaign>) {
    setCampaigns((existing) => existing.map((item) => item.id === id ? { ...item, ...update } : item));
  }

  function addCampaign() {
    const id = `${demoMode ? "demo-" : ""}campaign-${Date.now()}`;
    const template = campaigns[0];
    const pending: Campaign = { ...template, id, name: "New Pending Campaign", targetMarket: "Add target market", status: "Pending Approval", expectedStartDate: "2026-08-01", startDate: undefined, ownerId: currentUser.id, launchNotes: "Add launch notes before approval.", locked: true, accountIds: [] };
    setCampaigns((existing) => [...existing, pending]);
    setEditingId(id);
  }

  function selectContact(id: string) {
    const contact = contacts.find((item) => item.id === id);
    setSelectedContactId(id);
    setSelectedPhoneType(phoneOptions(contact!)[0]?.type ?? "Office");
    setNote("");
    setTaskText("");
  }

  function openAccount(account: Account) {
    const containingCampaign = campaigns.find((item) => item.accountIds.includes(account.id) && isReady(item)) ?? campaigns.find((item) => item.accountIds.includes(account.id));
    if (!containingCampaign) return;
    setSelectedCampaignId(containingCampaign.id);
    setAccountIndex(containingCampaign.accountIds.indexOf(account.id));
    setSelectedContactId("");
    setNotice("");
    setView(isReady(containingCampaign) ? "calling" : "overview");
  }

  function moveAccount(direction: number) {
    setAccountIndex((current) => Math.min(Math.max(current + direction, 0), campaignAccounts.length - 1));
    setSelectedContactId("");
    setSelectedPhoneType("Office");
    setNote("");
  }

  function logCall(result: CallResult) {
    if (!activeContact || !activeAccount || !selectedPhone) return;
    const timestamp = new Date().toISOString();
    setCallLogs((existing) => [{ id: `${demoMode ? "demo-" : ""}log-${timestamp}`, campaignId: campaign.id, accountId: activeAccount.id, contactId: activeContact.id, userId: currentUser.id, phoneType: selectedPhone.type, phoneNumber: selectedPhone.number, result, note: note.trim(), timestamp }, ...existing]);
    if (taskText.trim()) setTasks((existing) => [{ id: `${demoMode ? "demo-" : ""}task-${timestamp}`, contactId: activeContact.id, accountId: activeAccount.id, userId: currentUser.id, text: taskText.trim(), due: "Tomorrow", status: "Open" }, ...existing]);
    if (demoMode) setSimulationNotice(`${result} saved in this demo session only. No call was placed and no external system was updated.`);
    setNote(""); setTaskText("");
  }

  function createSql() {
    if (!activeContact || !activeAccount || sqls.some((sql) => sql.contactId === activeContact.id && sql.campaignId === campaign.id)) return;
    const timestamp = new Date().toISOString();
    setSqls((existing) => [{ id: `${demoMode ? "demo-" : ""}sql-${timestamp}`, campaignId: campaign.id, accountId: activeAccount.id, contactId: activeContact.id, userId: currentUser.id, rank: sqlRank, handoffNote: note.trim() || `${activeContact.name} meets the campaign criteria.`, createdAt: timestamp }, ...existing]);
    if (demoMode) setSimulationNotice("SQL saved to isolated demo state. Salesforce synchronization and notifications remain disabled.");
  }

  function exitDemoSession() {
    window.sessionStorage.removeItem(DEMO_SESSION_STORAGE_KEY);
    window.location.assign(exitPath);
  }

  return (
    <main className="application-root">
      {demoMode && <div className="demo-banner" role="status"><div><strong>DEMO MODE — Sample data only</strong><span>Real calls, email, notifications, deletion and external sync are disabled.</span></div><button type="button" onClick={exitDemoSession}>Exit Demo</button></div>}
      <div className="app-shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <div><p className="eyebrow">Mammoth Equipment</p><h1>BD Campaign Tool</h1><p className="muted">Campaigns, calls and handoffs</p></div>
        <nav className="nav-list">
          <button className={view === "campaigns" ? "active" : ""} onClick={() => setView("campaigns")}>Campaigns</button>
          <button className={view === "accounts" ? "active" : ""} onClick={() => setView("accounts")}>Accounts</button>
          <button className={view === "contacts" ? "active" : ""} onClick={() => setView("contacts")}>Contacts</button>
          <button className={view === "tasks" ? "active" : ""} onClick={() => setView("tasks")}>Tasks & assignments</button>
          <button className={view === "dashboard" ? "active" : ""} onClick={() => setView("dashboard")}>Reports</button>
          <button className={view === "training" ? "active" : ""} onClick={() => setView("training")}>Training</button>
          {(view === "overview" || view === "calling") && <>
            <button className={view === "overview" ? "active" : ""} onClick={() => setView("overview")}>Campaign overview</button>
            <button className={view === "calling" ? "active" : ""} onClick={startCalling}>Calling</button>
          </>}
        </nav>
        <div className="agent-card"><span className="avatar">{currentUser.name[0]}</span><div><strong>{currentUser.name}</strong><p>{currentUser.role} · {currentUser.email}</p>{demoMode ? <span className="demo-access">Isolated demo session</span> : signOutPath ? <a href={signOutPath}>Sign out</a> : null}</div></div>
      </aside>

      <section className="workspace">
        {view === "campaigns" && <CampaignsPage accounts={accounts} campaigns={campaigns} contacts={contacts} editingId={editingId} leaderboard={overallLeaderboard} onAdd={addCampaign} onEdit={setEditingId} onOpen={openCampaign} onUpdate={updateCampaign} users={users} />}
        {view === "accounts" && <AccountsPage accounts={accounts} contacts={contacts} onOpen={openAccount} />}
        {view === "contacts" && <ContactsPage accounts={accounts} callLogs={callLogs} contacts={contacts} />}
        {view === "tasks" && <TasksPage accounts={accounts} contacts={contacts} tasks={tasks} users={users} />}
        {view === "training" && <Training />}
        {view === "overview" && <CampaignOverview campaign={campaign} contacts={contacts} notice={notice} onBack={() => setView("campaigns")} onStart={startCalling} />}
        {view === "calling" && activeAccount && activeContact && <CallingConsole account={activeAccount} accountContacts={accountContacts} accountIndex={accountIndex} accountTotal={campaignAccounts.length} campaign={campaign} contact={activeContact} contactHistory={contactHistory} demoMode={demoMode} logs={callLogs} note={note} onCreateSql={createSql} onLogCall={logCall} onMoveAccount={moveAccount} onSelectContact={selectContact} onSimulateCall={() => setSimulationNotice(`Simulated call connected to ${activeContact.name}. Choose a disposition below; no real call was placed.`)} options={options} selectedPhone={selectedPhone} selectedPhoneType={selectedPhoneType} setNote={setNote} setPhoneType={setSelectedPhoneType} setSqlRank={setSqlRank} setTaskText={setTaskText} simulationNotice={simulationNotice} sqlRank={sqlRank} sqls={sqls} taskText={taskText} />}
        {view === "dashboard" && <Dashboard campaign={campaign} contacts={contacts} metrics={metrics} sqls={sqls} tasks={tasks} />}
      </section>
      </div>
    </main>
  );
}

function CampaignsPage({ accounts, campaigns, contacts, editingId, leaderboard, onAdd, onEdit, onOpen, onUpdate, users }: { accounts: Account[]; campaigns: Campaign[]; contacts: Contact[]; editingId: string | null; leaderboard: LeaderboardEntry[]; onAdd: () => void; onEdit: (id: string | null) => void; onOpen: (campaign: Campaign) => void; onUpdate: (id: string, update: Partial<Campaign>) => void; users: User[] }) {
  return <div className="screen">
    <div className="page-heading"><div><p className="eyebrow">Campaign management</p><h2>Campaigns</h2><p className="muted">Review launch readiness and open an approved campaign to begin calling.</p></div><button className="primary" onClick={onAdd}>+ Add pending campaign</button></div>
    <section className="campaign-leaderboard" aria-labelledby="caller-leaderboard-title">
      <div className="section-heading"><div><p className="eyebrow">Performance</p><h3 id="caller-leaderboard-title">Caller leaderboard</h3><p>Top callers across all campaigns, ranked by calls, connects and SQL quality.</p></div><span className="scope-pill">All campaigns</span></div>
      <div className="leaderboard-table" role="table" aria-label="Caller leaderboard">
        <div className="leaderboard-header" role="row"><span>Rank</span><span>Caller</span><span>Calls</span><span>Connects</span><span>SQLs</span><span>Points</span></div>
        {leaderboard.slice(0, 5).map((user, index) => <div className="leaderboard-row" role="row" key={user.id}>
          <span className={`rank rank-${index + 1}`}>{index + 1}</span><span className="leader-name"><i>{user.name[0]}</i><span><strong>{user.name}</strong><small>{user.role}</small></span></span><strong>{user.calls}</strong><strong>{user.connects}</strong><strong>{user.sqls}</strong><b>{user.points} pts</b>
        </div>)}
      </div>
      <p className="points-note">Scoring: 1 point per call attempt, 2 for voicemail, 4 for a connect, plus 5/10/15 points for Bronze/Silver/Gold SQLs.</p>
    </section>
    <div className="campaign-table-wrap"><table className="campaign-table"><thead><tr><th>Campaign</th><th>Target market</th><th>Status / launch</th><th>Accounts</th><th>Contacts</th><th>Owner</th><th>Ready</th><th></th></tr></thead><tbody>
      {campaigns.map((item) => {
        const accountCount = item.accountIds.length;
        const contactCount = contacts.filter((contact) => item.accountIds.includes(contact.accountId)).length;
        const owner = users.find((user) => user.id === item.ownerId);
        return <tr key={item.id} className={editingId === item.id ? "editing-row" : ""}>
          <td>{editingId === item.id ? <input value={item.name} onChange={(e) => onUpdate(item.id, { name: e.target.value })} /> : <><strong>{item.name}</strong><span>{item.launchNotes}</span></>}</td>
          <td>{editingId === item.id ? <input value={item.targetMarket} onChange={(e) => onUpdate(item.id, { targetMarket: e.target.value })} /> : item.targetMarket}</td>
          <td><span className={`status-badge status-${item.status.toLowerCase().replaceAll(" ", "-")}`}>{item.status}</span>{editingId === item.id ? <><select value={item.status} onChange={(e) => onUpdate(item.id, { status: e.target.value as CampaignStatus, locked: !["Approved", "Active"].includes(e.target.value) })}>{["Draft", "Pending Approval", "Approved", "Active", "Completed"].map((status) => <option key={status}>{status}</option>)}</select><input type="date" value={item.expectedStartDate} onChange={(e) => onUpdate(item.id, { expectedStartDate: e.target.value })} /></> : <span>{item.startDate ? `Started ${item.startDate}` : `Expected ${item.expectedStartDate}`}</span>}</td>
          <td>{accountCount}</td><td>{contactCount}</td><td>{owner?.name}</td>
          <td><span className={`ready-pill ${isReady(item) ? "ready" : "not-ready"}`}>{isReady(item) ? "Ready" : "Locked"}</span>{editingId === item.id && <button className="text-button" disabled={!["Approved", "Active"].includes(item.status)} onClick={() => onUpdate(item.id, { locked: !item.locked })}>{item.locked ? "Unlock calling" : "Lock calling"}</button>}</td>
          <td className="row-actions">{editingId === item.id ? <><textarea aria-label="Launch notes" value={item.launchNotes} onChange={(e) => onUpdate(item.id, { launchNotes: e.target.value })} /><button className="secondary" onClick={() => onEdit(null)}>Done</button></> : <><button className="secondary" onClick={() => onEdit(item.id)}>Edit</button><button className="primary" onClick={() => onOpen(item)}>Open</button></>}</td>
        </tr>;
      })}
    </tbody></table></div>
  </div>;
}

function AccountsPage({ accounts, contacts, onOpen }: { accounts: Account[]; contacts: Contact[]; onOpen: (account: Account) => void }) {
  return <div className="screen"><div className="page-heading"><div><p className="eyebrow">Account coverage</p><h2>Accounts</h2><p className="muted">Review each organization and open its detailed calling workspace.</p></div><span className="scope-pill">{accounts.length} accounts</span></div><div className="account-grid">{accounts.map((account) => {
    const accountContacts = contacts.filter((contact) => contact.accountId === account.id);
    return <article key={account.id}><div><span className="account-status">{account.status}</span><h3>{account.name}</h3><p>{account.market} · {account.size}</p></div><p>{account.notes}</p><div className="account-card-footer"><span>{accountContacts.length} contacts</span><button className="primary" onClick={() => onOpen(account)}>Open account details</button></div></article>;
  })}</div></div>;
}

function ContactsPage({ accounts, callLogs, contacts }: { accounts: Account[]; callLogs: CallLog[]; contacts: Contact[] }) {
  return <div className="screen"><div><p className="eyebrow">Contact list</p><h2>Contacts</h2><p className="muted">Phone fields and outcomes shown here are limited to the active data scope.</p></div><div className="campaign-table-wrap"><table><thead><tr><th>Name</th><th>Account</th><th>Title</th><th>Available phones</th><th>Latest result</th></tr></thead><tbody>{contacts.map((contact) => <tr key={contact.id}><td><strong>{contact.name}</strong><span>{contact.email}</span></td><td>{accounts.find((a) => a.id === contact.accountId)?.name}</td><td>{contact.title}</td><td>{phoneOptions(contact).map((phone) => <span key={phone.type}>{phone.type}: {phone.number}{phone.extension ? ` ext. ${phone.extension}` : ""}</span>)}{!phoneOptions(contact).length && <span>No phone available</span>}</td><td>{callLogs.find((log) => log.contactId === contact.id)?.result ?? "Not called"}</td></tr>)}</tbody></table></div></div>;
}

function TasksPage({ accounts, contacts, tasks, users }: { accounts: Account[]; contacts: Contact[]; tasks: FollowUpTask[]; users: User[] }) {
  return <div className="screen"><div className="page-heading"><div><p className="eyebrow">Work queue</p><h2>Tasks & assignments</h2><p className="muted">Follow-ups assigned to callers, the local sales representative, and the product SME.</p></div><span className="scope-pill">{tasks.filter((task) => task.status === "Open").length} open</span></div><div className="assignment-grid">{tasks.map((task) => {
    const contact = contacts.find((item) => item.id === task.contactId);
    const account = accounts.find((item) => item.id === task.accountId);
    const assignee = users.find((item) => item.id === task.userId);
    return <article key={task.id}><span className={`ready-pill ${task.status === "Open" ? "ready" : "not-ready"}`}>{task.status}</span><h3>{task.text}</h3><p>{contact?.name} · {account?.name}</p><div><strong>{assignee?.name}</strong><span>{assignee?.role} · Due {task.due}</span></div></article>;
  })}</div></div>;
}

function Training() {
  return <div className="screen training-screen">
    <div className="training-hero"><div><p className="eyebrow">Caller enablement</p><h2>Training centre</h2><p>Everything you need to launch a campaign, make consistent calls and understand your performance.</p></div><span className="training-badge">BD Campaign Tool guide</span></div>
    <section className="training-start"><div className="section-heading"><div><p className="eyebrow">Start here</p><h3>Run a calling session in four steps</h3></div></div><div className="step-grid">
      {[['1','Open a ready campaign','Choose a campaign marked Ready. Review its target market, script, questions and qualification criteria before calling.'],['2','Work account by account','Enter the calling workflow, select a contact and choose the best available office, direct or mobile number.'],['3','Log every outcome','Record Connected, Not connected or Voicemail immediately. Add a useful note and create a follow-up when needed.'],['4','Create the right SQL','When a contact meets the qualification criteria, choose Bronze, Silver or Gold and include need, timing and the next action.']].map(([number,title,copy]) => <article key={number}><span>{number}</span><h3>{title}</h3><p>{copy}</p></article>)}
    </div></section>
    <div className="training-grid">
      <section><div className="section-heading"><div><p className="eyebrow">KPI guide</p><h3>How performance is calculated</h3></div></div><div className="definition-list">
        <article><strong>Calls</strong><p>Completed call attempts logged as Connected, Not connected or Voicemail. Skipped contacts do not count as calls.</p></article>
        <article><strong>Connects</strong><p>Calls where you reached the contact and recorded Connected.</p><code>Connect rate = Connects ÷ Calls × 100</code></article>
        <article><strong>SQLs</strong><p>Sales-qualified leads created after the contact meets the campaign qualification criteria.</p><code>SQL conversion = SQLs ÷ Connects × 100</code></article>
        <article><strong>Points</strong><p>Call outcome points plus SQL quality points. Points rank callers on the leaderboard; they do not replace the underlying KPIs.</p></article>
      </div></section>
      <section><div className="section-heading"><div><p className="eyebrow">Points</p><h3>Leaderboard scoring</h3></div></div><div className="score-list">
        <article><span className="score-icon call-score">C</span><div><strong>Call attempt</strong><p>Not connected</p></div><b>1 pt</b></article>
        <article><span className="score-icon voicemail-score">V</span><div><strong>Voicemail</strong><p>Logged voicemail outcome</p></div><b>2 pts</b></article>
        <article><span className="score-icon connect-score">✓</span><div><strong>Connect</strong><p>Live contact reached</p></div><b>4 pts</b></article>
        <article><span className="score-icon bronze-score">B</span><div><strong>Bronze SQL</strong><p>Qualified, early-stage opportunity</p></div><b>5 pts</b></article>
        <article><span className="score-icon silver-score">S</span><div><strong>Silver SQL</strong><p>Clear need with useful timing or next step</p></div><b>10 pts</b></article>
        <article><span className="score-icon gold-score">G</span><div><strong>Gold SQL</strong><p>Strong fit, near-term need and committed follow-up</p></div><b>15 pts</b></article>
      </div><p className="callout-note"><strong>Skipped contacts = 0 points.</strong> Use Skip when a contact cannot be called, not when there was a genuine attempt.</p></section>
    </div>
    <section><div className="section-heading"><div><p className="eyebrow">Campaign features</p><h3>From setup to handoff</h3></div></div><div className="feature-grid">
      <article><span>01</span><h3>Campaign readiness</h3><p>Draft and Pending Approval campaigns stay locked. Calling opens when a campaign is Approved or Active and unlocked.</p></article>
      <article><span>02</span><h3>Overview & script</h3><p>Use the campaign overview for launch notes, talk track, discovery questions and the exact qualification criteria.</p></article>
      <article><span>03</span><h3>Calling workspace</h3><p>Move account by account, switch contacts and phone types, log outcomes, notes and follow-up actions in one place.</p></article>
      <article><span>04</span><h3>Reports & contact list</h3><p>Track campaign KPIs and follow-ups in reports. Use the contact list to review phone fields and latest outcomes.</p></article>
    </div></section>
    <section className="quality-bar"><div><p className="eyebrow">A strong handoff includes</p><h3>Need · timing · current equipment · decision process · requested next action</h3></div><p>Write the handoff so the sales rep can act without replaying the call.</p></section>
  </div>;
}

function CampaignOverview({ campaign, contacts, notice, onBack, onStart }: { campaign: Campaign; contacts: Contact[]; notice: string; onBack: () => void; onStart: () => void }) {
  return <div className="screen"><div className="hero-row"><div><button className="back-label" onClick={onBack} type="button">← All campaigns</button><h2>{campaign.name}</h2><p>{campaign.summary}</p></div><button className="primary" onClick={onStart}>{isReady(campaign) ? "Enter calling workflow" : "Check campaign readiness"}</button></div>
    {notice && <div className="readiness-message" role="alert"><strong>Campaign locked</strong><p>{notice}</p><p><b>Launch notes:</b> {campaign.launchNotes} <b>Expected start:</b> {campaign.expectedStartDate}</p></div>}
    <div className="metric-strip"><Metric label="Status" value={campaign.status} /><Metric label="Accounts" value={campaign.accountIds.length} /><Metric label="Contacts" value={contacts.filter((c) => campaign.accountIds.includes(c.accountId)).length} /><Metric label="Expected launch" value={campaign.expectedStartDate} /><Metric label="Calling" value={isReady(campaign) ? "Unlocked" : "Locked"} /></div>
    <div className="overview-grid"><InfoBlock title="Launch notes" items={[campaign.launchNotes]} /><InfoBlock title="Script" items={campaign.script} /><InfoBlock title="Key questions" items={campaign.keyQuestions} /><InfoBlock title="Qualification criteria" items={campaign.qualificationCriteria} /></div>
  </div>;
}

function CallingConsole(props: { account: Account; accountContacts: Contact[]; accountIndex: number; accountTotal: number; campaign: Campaign; contact: Contact; contactHistory: CallLog[]; demoMode: boolean; logs: CallLog[]; note: string; onCreateSql: () => void; onLogCall: (result: CallResult) => void; onMoveAccount: (direction: number) => void; onSelectContact: (id: string) => void; onSimulateCall: () => void; options: ReturnType<typeof phoneOptions>; selectedPhone?: ReturnType<typeof phoneOptions>[number]; selectedPhoneType: PhoneType; setNote: (v: string) => void; setPhoneType: (v: PhoneType) => void; setSqlRank: (v: SqlRank) => void; setTaskText: (v: string) => void; simulationNotice: string; sqlRank: SqlRank; sqls: SalesQualifiedLead[]; taskText: string }) {
  const { account, accountContacts, accountIndex, accountTotal, campaign, contact, contactHistory, demoMode, logs, note, onCreateSql, onLogCall, onMoveAccount, onSelectContact, onSimulateCall, options, selectedPhone, selectedPhoneType, setNote, setPhoneType, setSqlRank, setTaskText, simulationNotice, sqlRank, sqls, taskText } = props;
  const isSql = sqls.some((sql) => sql.contactId === contact.id && sql.campaignId === campaign.id);
  return <div className="calling-workspace">
    <aside className="account-panel"><p className="eyebrow">Account {accountIndex + 1} of {accountTotal}</p><h2>{account.name}</h2><span className="account-status">{account.status}</span><p>{account.market} · {account.size}</p><div className="account-nav"><button disabled={accountIndex === 0} onClick={() => onMoveAccount(-1)}>← Previous</button><button disabled={accountIndex === accountTotal - 1} onClick={() => onMoveAccount(1)}>Next →</button></div><section><h3>Account notes</h3><p>{account.notes}</p></section><section><h3>Account history</h3>{account.history.map((line) => <p className="history-line" key={line}>{line}</p>)}</section></aside>
    <aside className="contact-panel"><div><p className="eyebrow">Contacts</p><h3>{accountContacts.length} people at this account</h3></div><div className="contact-picker">{accountContacts.map((item) => { const latest = logs.find((log) => log.contactId === item.id); const hasSql = sqls.some((sql) => sql.contactId === item.id); const best = phoneOptions(item)[0]; return <button className={item.id === contact.id ? "selected" : ""} key={item.id} onClick={() => onSelectContact(item.id)}><span><strong>{item.name}</strong><small>{item.title}</small><small>{best ? `${best.type}: ${best.number}` : "No phone number"}</small></span><span className="contact-indicators"><i>{hasSql ? "SQL created" : latest?.result ?? "Not called"}</i></span></button>; })}</div></aside>
    <section className="call-main-panel"><div className="call-header"><div><p className="eyebrow">Selected contact</p><h2>{contact.name}</h2><p>{contact.title} · {contact.email}</p></div>{selectedPhone ? demoMode ? <button className="call-link" onClick={onSimulateCall}>Simulate {selectedPhone.type} call</button> : <a className="call-link" href={createTelLink(selectedPhone.number)}>Call {selectedPhone.type}</a> : <span className="no-phone">No phone available</span>}</div>
      {demoMode && <div className="demo-safety-note"><strong>Simulation only</strong><p>{simulationNotice || "Click Simulate call, then record a disposition. RingCentral, Zoom Phone, email, Salesforce and notifications are not contacted."}</p></div>}
      <div className="phone-grid">{options.length ? options.map((option) => <button className={selectedPhoneType === option.type ? "selected" : ""} key={option.type} onClick={() => setPhoneType(option.type)}><span>{option.type}</span><strong>{option.number}</strong>{option.extension && <small>Extension {option.extension}</small>}</button>) : <p className="muted">This contact has no phone numbers. You can skip them or use email.</p>}</div>
      <label>Call note<textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Short outcome note…" /></label>
      <div className="quick-actions"><button className="connected" disabled={!selectedPhone} onClick={() => onLogCall("Connected")}>Connected</button><button disabled={!selectedPhone} onClick={() => onLogCall("Not connected")}>Not connected</button><button disabled={!selectedPhone} onClick={() => onLogCall("Voicemail")}>Voicemail</button><button onClick={() => onLogCall("Skipped")}>Skipped</button></div>
      <div className="call-detail-grid"><label>Follow-up action<input value={taskText} onChange={(e) => setTaskText(e.target.value)} placeholder="Send specs, schedule retry…" /></label><div className="sql-inline"><select aria-label="SQL rank" value={sqlRank} onChange={(e) => setSqlRank(e.target.value as SqlRank)}><option>Gold</option><option>Silver</option><option>Bronze</option></select><button disabled={isSql} onClick={onCreateSql}>{isSql ? "SQL created" : "Create SQL"}</button></div></div>
      <section><h3>Call history</h3><div className="history-list">{contactHistory.length ? contactHistory.map((log) => <article key={log.id}><strong>{log.result}</strong><span>{log.phoneType} · {log.phoneNumber} · {new Date(log.timestamp).toLocaleString()}</span>{log.note && <p>{log.note}</p>}</article>) : <p className="muted">No calls logged for this contact.</p>}</div></section>
    </section>
  </div>;
}

function Dashboard({ campaign, contacts, metrics, sqls, tasks }: { campaign: Campaign; contacts: Contact[]; metrics: { completed: number; connects: number; voicemails: number; sqlCount: number; callsByUser: LeaderboardEntry[] }; sqls: SalesQualifiedLead[]; tasks: FollowUpTask[] }) {
  return <div className="screen"><div><p className="eyebrow">{campaign.name}</p><h2>Team dashboard</h2></div><div className="metric-strip"><Metric label="Calls" value={metrics.completed} /><Metric label="Connects" value={metrics.connects} /><Metric label="Voicemails" value={metrics.voicemails} /><Metric label="SQLs" value={metrics.sqlCount} /></div><div className="dashboard-grid"><section><h3>Leaderboard</h3><div className="leaderboard">{[...metrics.callsByUser].sort((a,b) => b.points-a.points).map((user, index) => <article key={user.id}><span>{index+1}</span><div><strong>{user.name}</strong><p>{user.calls} calls · {user.connects} connects · {user.sqls} SQLs</p></div><b>{user.points} pts</b></article>)}</div></section><section><h3>Open follow-ups</h3><div className="history-list">{tasks.filter((task) => task.status === "Open").map((task) => <article key={task.id}><strong>{task.text}</strong><span>{contacts.find((c) => c.id === task.contactId)?.name} · {task.due}</span></article>)}</div></section><section><h3>Recent SQLs</h3><div className="history-list">{sqls.filter((sql) => sql.campaignId === campaign.id).map((sql) => <article key={sql.id}><strong>{sql.rank} · {contacts.find((c) => c.id === sql.contactId)?.name}</strong><p>{sql.handoffNote}</p></article>)}</div></section></div></div>;
}

function InfoBlock({ title, items }: { title: string; items: string[] }) { return <section><h3>{title}</h3><ul>{items.map((item) => <li key={item}>{item}</li>)}</ul></section>; }
function Metric({ label, value }: { label: string; value: number | string }) { return <div className="metric"><span>{label}</span><strong>{value}</strong></div>; }
