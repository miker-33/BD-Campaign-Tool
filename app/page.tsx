"use client";

import { useMemo, useState } from "react";
import {
  accounts,
  callLogs as initialCallLogs,
  campaigns as initialCampaigns,
  contacts,
  followUpTasks as initialTasks,
  salesQualifiedLeads as initialSqls,
  users,
  type CallLog,
  type CallResult,
  type Campaign,
  type CampaignStatus,
  type FollowUpTask,
  type PhoneType,
  type SalesQualifiedLead,
  type SqlRank,
} from "./lib/sampleData";
import { createTelLink } from "./lib/integrations";

type View = "campaigns" | "overview" | "calling" | "dashboard" | "database";
const currentUser = users[0];
const resultPoints: Record<CallResult, number> = { Connected: 4, "Not connected": 1, Voicemail: 2, Skipped: 1 };
const sqlRankPoints: Record<SqlRank, number> = { Gold: 15, Silver: 10, Bronze: 10 };

function phoneOptions(contact: (typeof contacts)[number]) {
  return [
    contact.officePhone && { type: "Office" as PhoneType, number: contact.officePhone, extension: contact.officeExtension },
    contact.directPhone && { type: "Direct" as PhoneType, number: contact.directPhone },
    contact.mobilePhone && { type: "Mobile" as PhoneType, number: contact.mobilePhone },
  ].filter(Boolean) as { type: PhoneType; number: string; extension?: string }[];
}

function isReady(campaign: Campaign) {
  return (campaign.status === "Approved" || campaign.status === "Active") && !campaign.locked;
}

export default function Home() {
  const [campaigns, setCampaigns] = useState(initialCampaigns);
  const [selectedCampaignId, setSelectedCampaignId] = useState(initialCampaigns[0].id);
  const [view, setView] = useState<View>("campaigns");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [callLogs, setCallLogs] = useState<CallLog[]>(initialCallLogs);
  const [tasks, setTasks] = useState<FollowUpTask[]>(initialTasks);
  const [sqls, setSqls] = useState<SalesQualifiedLead[]>(initialSqls);
  const [accountIndex, setAccountIndex] = useState(0);
  const [selectedContactId, setSelectedContactId] = useState("");
  const [selectedPhoneType, setSelectedPhoneType] = useState<PhoneType>("Office");
  const [note, setNote] = useState("");
  const [taskText, setTaskText] = useState("");
  const [sqlRank, setSqlRank] = useState<SqlRank>("Silver");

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
    const callsByUser = users.map((user) => {
      const logs = campaignLogs.filter((log) => log.userId === user.id);
      const userSqls = sqls.filter((sql) => sql.userId === user.id && sql.campaignId === campaign.id);
      return { ...user, calls: logs.length, connects: logs.filter((log) => log.result === "Connected").length, sqls: userSqls.length, points: logs.reduce((sum, log) => sum + resultPoints[log.result], 0) + userSqls.reduce((sum, sql) => sum + sqlRankPoints[sql.rank], 0) };
    });
    return { completed: campaignLogs.length, connects: campaignLogs.filter((log) => log.result === "Connected").length, voicemails: campaignLogs.filter((log) => log.result === "Voicemail").length, sqlCount: sqls.filter((sql) => sql.campaignId === campaign.id).length, callsByUser };
  }, [callLogs, sqls, campaign.id]);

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
    const id = `campaign-${Date.now()}`;
    const template = initialCampaigns[0];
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

  function moveAccount(direction: number) {
    setAccountIndex((current) => Math.min(Math.max(current + direction, 0), campaignAccounts.length - 1));
    setSelectedContactId("");
    setSelectedPhoneType("Office");
    setNote("");
  }

  function logCall(result: CallResult) {
    if (!activeContact || !activeAccount || !selectedPhone) return;
    const timestamp = new Date().toISOString();
    setCallLogs((existing) => [{ id: `log-${timestamp}`, campaignId: campaign.id, accountId: activeAccount.id, contactId: activeContact.id, userId: currentUser.id, phoneType: selectedPhone.type, phoneNumber: selectedPhone.number, result, note: note.trim(), timestamp }, ...existing]);
    if (taskText.trim()) setTasks((existing) => [{ id: `task-${timestamp}`, contactId: activeContact.id, accountId: activeAccount.id, userId: currentUser.id, text: taskText.trim(), due: "Tomorrow", status: "Open" }, ...existing]);
    setNote(""); setTaskText("");
  }

  function createSql() {
    if (!activeContact || !activeAccount || sqls.some((sql) => sql.contactId === activeContact.id && sql.campaignId === campaign.id)) return;
    const timestamp = new Date().toISOString();
    setSqls((existing) => [{ id: `sql-${timestamp}`, campaignId: campaign.id, accountId: activeAccount.id, contactId: activeContact.id, userId: currentUser.id, rank: sqlRank, handoffNote: note.trim() || `${activeContact.name} meets the campaign criteria.`, createdAt: timestamp }, ...existing]);
  }

  return (
    <main className="app-shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <div><p className="eyebrow">Mammoth Equipment</p><h1>BD Campaign Tool</h1><p className="muted">Campaigns, calls and handoffs</p></div>
        <nav className="nav-list">
          <button className={view === "campaigns" ? "active" : ""} onClick={() => setView("campaigns")}>Campaigns</button>
          {view !== "campaigns" && <>
            <button className={view === "overview" ? "active" : ""} onClick={() => setView("overview")}>Campaign overview</button>
            <button className={view === "calling" ? "active" : ""} onClick={startCalling}>Calling</button>
            <button className={view === "dashboard" ? "active" : ""} onClick={() => setView("dashboard")}>Team dashboard</button>
            <button className={view === "database" ? "active" : ""} onClick={() => setView("database")}>Database</button>
          </>}
        </nav>
        <div className="agent-card"><span className="avatar">{currentUser.name[0]}</span><div><strong>{currentUser.name}</strong><p>{currentUser.role}</p></div></div>
      </aside>

      <section className="workspace">
        {view === "campaigns" && <CampaignsPage campaigns={campaigns} editingId={editingId} onAdd={addCampaign} onEdit={setEditingId} onOpen={openCampaign} onUpdate={updateCampaign} />}
        {view === "overview" && <CampaignOverview campaign={campaign} notice={notice} onBack={() => setView("campaigns")} onStart={startCalling} />}
        {view === "calling" && activeAccount && activeContact && <CallingConsole account={activeAccount} accountContacts={accountContacts} accountIndex={accountIndex} accountTotal={campaignAccounts.length} campaign={campaign} contact={activeContact} contactHistory={contactHistory} logs={callLogs} note={note} onCreateSql={createSql} onLogCall={logCall} onMoveAccount={moveAccount} onSelectContact={selectContact} options={options} selectedPhone={selectedPhone} selectedPhoneType={selectedPhoneType} setNote={setNote} setPhoneType={setSelectedPhoneType} setSqlRank={setSqlRank} setTaskText={setTaskText} sqlRank={sqlRank} sqls={sqls} taskText={taskText} />}
        {view === "dashboard" && <Dashboard campaign={campaign} metrics={metrics} sqls={sqls} tasks={tasks} />}
        {view === "database" && <Database callLogs={callLogs} />}
      </section>
    </main>
  );
}

function CampaignsPage({ campaigns, editingId, onAdd, onEdit, onOpen, onUpdate }: { campaigns: Campaign[]; editingId: string | null; onAdd: () => void; onEdit: (id: string | null) => void; onOpen: (campaign: Campaign) => void; onUpdate: (id: string, update: Partial<Campaign>) => void }) {
  return <div className="screen">
    <div className="page-heading"><div><p className="eyebrow">Campaign management</p><h2>Campaigns</h2><p className="muted">Review launch readiness and open an approved campaign to begin calling.</p></div><button className="primary" onClick={onAdd}>+ Add pending campaign</button></div>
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

function CampaignOverview({ campaign, notice, onBack, onStart }: { campaign: Campaign; notice: string; onBack: () => void; onStart: () => void }) {
  return <div className="screen"><div className="hero-row"><div><button className="back-label" onClick={onBack} type="button">← All campaigns</button><h2>{campaign.name}</h2><p>{campaign.summary}</p></div><button className="primary" onClick={onStart}>{isReady(campaign) ? "Enter calling workflow" : "Check campaign readiness"}</button></div>
    {notice && <div className="readiness-message" role="alert"><strong>Campaign locked</strong><p>{notice}</p><p><b>Launch notes:</b> {campaign.launchNotes} <b>Expected start:</b> {campaign.expectedStartDate}</p></div>}
    <div className="metric-strip"><Metric label="Status" value={campaign.status} /><Metric label="Accounts" value={campaign.accountIds.length} /><Metric label="Contacts" value={contacts.filter((c) => campaign.accountIds.includes(c.accountId)).length} /><Metric label="Expected launch" value={campaign.expectedStartDate} /><Metric label="Calling" value={isReady(campaign) ? "Unlocked" : "Locked"} /></div>
    <div className="overview-grid"><InfoBlock title="Launch notes" items={[campaign.launchNotes]} /><InfoBlock title="Script" items={campaign.script} /><InfoBlock title="Key questions" items={campaign.keyQuestions} /><InfoBlock title="Qualification criteria" items={campaign.qualificationCriteria} /></div>
  </div>;
}

function CallingConsole(props: { account: (typeof accounts)[number]; accountContacts: typeof contacts; accountIndex: number; accountTotal: number; campaign: Campaign; contact: (typeof contacts)[number]; contactHistory: CallLog[]; logs: CallLog[]; note: string; onCreateSql: () => void; onLogCall: (result: CallResult) => void; onMoveAccount: (direction: number) => void; onSelectContact: (id: string) => void; options: ReturnType<typeof phoneOptions>; selectedPhone?: ReturnType<typeof phoneOptions>[number]; selectedPhoneType: PhoneType; setNote: (v: string) => void; setPhoneType: (v: PhoneType) => void; setSqlRank: (v: SqlRank) => void; setTaskText: (v: string) => void; sqlRank: SqlRank; sqls: SalesQualifiedLead[]; taskText: string }) {
  const { account, accountContacts, accountIndex, accountTotal, campaign, contact, contactHistory, logs, note, onCreateSql, onLogCall, onMoveAccount, onSelectContact, options, selectedPhone, selectedPhoneType, setNote, setPhoneType, setSqlRank, setTaskText, sqlRank, sqls, taskText } = props;
  const isSql = sqls.some((sql) => sql.contactId === contact.id && sql.campaignId === campaign.id);
  return <div className="calling-workspace">
    <aside className="account-panel"><p className="eyebrow">Account {accountIndex + 1} of {accountTotal}</p><h2>{account.name}</h2><span className="account-status">{account.status}</span><p>{account.market} · {account.size}</p><div className="account-nav"><button disabled={accountIndex === 0} onClick={() => onMoveAccount(-1)}>← Previous</button><button disabled={accountIndex === accountTotal - 1} onClick={() => onMoveAccount(1)}>Next →</button></div><section><h3>Account notes</h3><p>{account.notes}</p></section><section><h3>Account history</h3>{account.history.map((line) => <p className="history-line" key={line}>{line}</p>)}</section></aside>
    <aside className="contact-panel"><div><p className="eyebrow">Contacts</p><h3>{accountContacts.length} people at this account</h3></div><div className="contact-picker">{accountContacts.map((item) => { const latest = logs.find((log) => log.contactId === item.id); const hasSql = sqls.some((sql) => sql.contactId === item.id); const best = phoneOptions(item)[0]; return <button className={item.id === contact.id ? "selected" : ""} key={item.id} onClick={() => onSelectContact(item.id)}><span><strong>{item.name}</strong><small>{item.title}</small><small>{best ? `${best.type}: ${best.number}` : "No phone number"}</small></span><span className="contact-indicators"><i>{hasSql ? "SQL created" : latest?.result ?? "Not called"}</i></span></button>; })}</div></aside>
    <section className="call-main-panel"><div className="call-header"><div><p className="eyebrow">Selected contact</p><h2>{contact.name}</h2><p>{contact.title} · {contact.email}</p></div>{selectedPhone ? <a className="call-link" href={createTelLink(selectedPhone.number)}>Call {selectedPhone.type}</a> : <span className="no-phone">No phone available</span>}</div>
      <div className="phone-grid">{options.length ? options.map((option) => <button className={selectedPhoneType === option.type ? "selected" : ""} key={option.type} onClick={() => setPhoneType(option.type)}><span>{option.type}</span><strong>{option.number}</strong>{option.extension && <small>Extension {option.extension}</small>}</button>) : <p className="muted">This contact has no phone numbers. You can skip them or use email.</p>}</div>
      <label>Call note<textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Short outcome note…" /></label>
      <div className="quick-actions"><button className="connected" disabled={!selectedPhone} onClick={() => onLogCall("Connected")}>Connected</button><button disabled={!selectedPhone} onClick={() => onLogCall("Not connected")}>Not connected</button><button disabled={!selectedPhone} onClick={() => onLogCall("Voicemail")}>Voicemail</button><button onClick={() => onLogCall("Skipped")}>Skipped</button></div>
      <div className="call-detail-grid"><label>Follow-up action<input value={taskText} onChange={(e) => setTaskText(e.target.value)} placeholder="Send specs, schedule retry…" /></label><div className="sql-inline"><select aria-label="SQL rank" value={sqlRank} onChange={(e) => setSqlRank(e.target.value as SqlRank)}><option>Gold</option><option>Silver</option><option>Bronze</option></select><button disabled={isSql} onClick={onCreateSql}>{isSql ? "SQL created" : "Create SQL"}</button></div></div>
      <section><h3>Call history</h3><div className="history-list">{contactHistory.length ? contactHistory.map((log) => <article key={log.id}><strong>{log.result}</strong><span>{log.phoneType} · {log.phoneNumber} · {new Date(log.timestamp).toLocaleString()}</span>{log.note && <p>{log.note}</p>}</article>) : <p className="muted">No calls logged for this contact.</p>}</div></section>
    </section>
  </div>;
}

function Dashboard({ campaign, metrics, sqls, tasks }: { campaign: Campaign; metrics: { completed: number; connects: number; voicemails: number; sqlCount: number; callsByUser: Array<(typeof users)[number] & { calls: number; connects: number; sqls: number; points: number }> }; sqls: SalesQualifiedLead[]; tasks: FollowUpTask[] }) {
  return <div className="screen"><div><p className="eyebrow">{campaign.name}</p><h2>Team dashboard</h2></div><div className="metric-strip"><Metric label="Calls" value={metrics.completed} /><Metric label="Connects" value={metrics.connects} /><Metric label="Voicemails" value={metrics.voicemails} /><Metric label="SQLs" value={metrics.sqlCount} /></div><div className="dashboard-grid"><section><h3>Leaderboard</h3><div className="leaderboard">{[...metrics.callsByUser].sort((a,b) => b.points-a.points).map((user, index) => <article key={user.id}><span>{index+1}</span><div><strong>{user.name}</strong><p>{user.calls} calls · {user.connects} connects · {user.sqls} SQLs</p></div><b>{user.points} pts</b></article>)}</div></section><section><h3>Open follow-ups</h3><div className="history-list">{tasks.filter((task) => task.status === "Open").map((task) => <article key={task.id}><strong>{task.text}</strong><span>{contacts.find((c) => c.id === task.contactId)?.name} · {task.due}</span></article>)}</div></section><section><h3>Recent SQLs</h3><div className="history-list">{sqls.filter((sql) => sql.campaignId === campaign.id).map((sql) => <article key={sql.id}><strong>{sql.rank} · {contacts.find((c) => c.id === sql.contactId)?.name}</strong><p>{sql.handoffNote}</p></article>)}</div></section></div></div>;
}

function Database({ callLogs }: { callLogs: CallLog[] }) {
  return <div className="screen"><div><p className="eyebrow">Database</p><h2>Contacts and accounts</h2></div><div className="campaign-table-wrap"><table><thead><tr><th>Name</th><th>Account</th><th>Title</th><th>Available phones</th><th>Latest result</th></tr></thead><tbody>{contacts.map((contact) => <tr key={contact.id}><td><strong>{contact.name}</strong><span>{contact.email}</span></td><td>{accounts.find((a) => a.id === contact.accountId)?.name}</td><td>{contact.title}</td><td>{phoneOptions(contact).map((phone) => <span key={phone.type}>{phone.type}: {phone.number}{phone.extension ? ` ext. ${phone.extension}` : ""}</span>)}{!phoneOptions(contact).length && <span>No phone available</span>}</td><td>{callLogs.find((log) => log.contactId === contact.id)?.result ?? "Not called"}</td></tr>)}</tbody></table></div></div>;
}

function InfoBlock({ title, items }: { title: string; items: string[] }) { return <section><h3>{title}</h3><ul>{items.map((item) => <li key={item}>{item}</li>)}</ul></section>; }
function Metric({ label, value }: { label: string; value: number | string }) { return <div className="metric"><span>{label}</span><strong>{value}</strong></div>; }
