"use client";

import { useMemo, useState } from "react";
import {
  accounts,
  activeCampaign,
  type CallLog,
  type CallResult,
  callLogs as initialCallLogs,
  contacts,
  type FollowUpTask,
  followUpTasks as initialTasks,
  type SalesQualifiedLead,
  type SqlRank,
  salesQualifiedLeads as initialSqls,
  users,
} from "./lib/sampleData";
import {
  buildContactSummary,
  createTelLink,
  exportCampaignCsv,
} from "./lib/integrations";

type View = "overview" | "calling" | "dashboard" | "database";
const resultPoints: Record<CallResult, number> = {
  Connected: 4,
  "Not connected": 1,
  Voicemail: 2,
  Skipped: 1,
};

const sqlRankPoints: Record<SqlRank, number> = {
  Gold: 15,
  Silver: 10,
  Bronze: 10,
};

const currentUser = users[0];

export default function Home() {
  const [view, setView] = useState<View>("overview");
  const [callLogs, setCallLogs] = useState<CallLog[]>(initialCallLogs);
  const [tasks, setTasks] = useState<FollowUpTask[]>(initialTasks);
  const [sqls, setSqls] = useState<SalesQualifiedLead[]>(initialSqls);
  const [activeIndex, setActiveIndex] = useState(0);
  const [note, setNote] = useState("");
  const [taskText, setTaskText] = useState("");
  const [sqlRank, setSqlRank] = useState<SqlRank>("Silver");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");

  const activeContact = contacts[activeIndex % contacts.length];
  const activeAccount = accounts.find(
    (account) => account.id === activeContact.accountId,
  );

  const contactHistory = callLogs
    .filter((log) => log.contactId === activeContact.id)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  const metrics = useMemo(() => {
    const completed = callLogs.length;
    const connects = callLogs.filter((log) => log.result === "Connected").length;
    const voicemails = callLogs.filter((log) => log.result === "Voicemail").length;
    const skips = callLogs.filter((log) => log.result === "Skipped").length;

    const callsByUser = users.map((user) => {
      const userLogs = callLogs.filter((log) => log.userId === user.id);
      const userSqls = sqls.filter((sql) => sql.userId === user.id);
      const callPoints = userLogs.reduce(
        (total, log) => total + resultPoints[log.result],
        0,
      );
      const sqlPoints = userSqls.reduce(
        (total, sql) => total + sqlRankPoints[sql.rank],
        0,
      );

      return {
        ...user,
        calls: userLogs.length,
        connects: userLogs.filter((log) => log.result === "Connected").length,
        sqls: userSqls.length,
        points: callPoints + sqlPoints,
      };
    });

    return { completed, connects, voicemails, skips, sqlCount: sqls.length, callsByUser };
  }, [callLogs, sqls]);

  const filteredContacts = contacts.filter((contact) => {
    const account = accounts.find((item) => item.id === contact.accountId);
    const latestLog = callLogs.find((log) => log.contactId === contact.id);
    const haystack = `${contact.name} ${contact.title} ${contact.email} ${contact.location} ${account?.name} ${account?.market}`.toLowerCase();
    const matchesSearch = haystack.includes(search.toLowerCase());
    const matchesStatus =
      statusFilter === "All" || latestLog?.result === statusFilter || contact.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  function logCall(result: CallResult) {
    const timestamp = new Date().toISOString();
    const newLog: CallLog = {
      id: `log-${timestamp}`,
      campaignId: activeCampaign.id,
      contactId: activeContact.id,
      userId: currentUser.id,
      result,
      note: note.trim(),
      timestamp,
    };

    setCallLogs((existing) => [newLog, ...existing]);

    if (taskText.trim()) {
      setTasks((existing) => [
        {
          id: `task-${timestamp}`,
          contactId: activeContact.id,
          accountId: activeContact.accountId,
          userId: currentUser.id,
          text: taskText.trim(),
          due: "Tomorrow",
          status: "Open",
        },
        ...existing,
      ]);
    }

    setNote("");
    setTaskText("");
    setActiveIndex((current) => (current + 1) % contacts.length);
  }

  function createSql() {
    const timestamp = new Date().toISOString();
    const alreadyExists = sqls.some((sql) => sql.contactId === activeContact.id);

    if (alreadyExists) {
      return;
    }

    setSqls((existing) => [
      {
        id: `sql-${timestamp}`,
        campaignId: activeCampaign.id,
        accountId: activeContact.accountId,
        contactId: activeContact.id,
        userId: currentUser.id,
        rank: sqlRank,
        handoffNote:
          note.trim() ||
          `${activeContact.name} meets the campaign criteria. Sales should follow up within one business day.`,
        createdAt: timestamp,
      },
      ...existing,
    ]);
  }

  function nextContact() {
    setNote("");
    setTaskText("");
    setActiveIndex((current) => (current + 1) % contacts.length);
  }

  return (
    <main className="app-shell">
      <aside className="sidebar" aria-label="Primary">
        <div>
          <p className="eyebrow">BD Campaign Tool</p>
          <h1>{activeCampaign.name}</h1>
          <p className="muted">{activeCampaign.targetMarket}</p>
        </div>

        <nav className="nav-list">
          {[
            ["overview", "Overview"],
            ["calling", "Calling"],
            ["dashboard", "Team dashboard"],
            ["database", "Database"],
          ].map(([id, label]) => (
            <button
              className={view === id ? "active" : ""}
              key={id}
              onClick={() => setView(id as View)}
              type="button"
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="agent-card">
          <span className="avatar">{currentUser.name.slice(0, 1)}</span>
          <div>
            <strong>{currentUser.name}</strong>
            <p>{currentUser.role}</p>
          </div>
        </div>
      </aside>

      <section className="workspace">
        {view === "overview" && (
          <Overview
            callsCompleted={metrics.completed}
            contactsTotal={contacts.length}
            onExport={exportCampaignCsv}
            onStart={() => setView("calling")}
          />
        )}

        {view === "calling" && activeAccount && (
          <CallingConsole
            account={activeAccount}
            contact={activeContact}
            contactHistory={contactHistory}
            note={note}
            onCreateSql={createSql}
            onLogCall={logCall}
            onNext={nextContact}
            setNote={setNote}
            setSqlRank={setSqlRank}
            setTaskText={setTaskText}
            sqlRank={sqlRank}
            sqls={sqls}
            taskText={taskText}
          />
        )}

        {view === "dashboard" && (
          <Dashboard metrics={metrics} sqls={sqls} tasks={tasks} />
        )}

        {view === "database" && (
          <Database
            callLogs={callLogs}
            filteredContacts={filteredContacts}
            search={search}
            setSearch={setSearch}
            setStatusFilter={setStatusFilter}
            statusFilter={statusFilter}
          />
        )}
      </section>
    </main>
  );
}

function Overview({
  callsCompleted,
  contactsTotal,
  onExport,
  onStart,
}: {
  callsCompleted: number;
  contactsTotal: number;
  onExport: () => void;
  onStart: () => void;
}) {
  return (
    <div className="screen">
      <div className="hero-row">
        <div>
          <p className="eyebrow">Campaign overview</p>
          <h2>{activeCampaign.name}</h2>
          <p>{activeCampaign.summary}</p>
        </div>
        <div className="hero-actions">
          <button className="secondary" onClick={onExport} type="button">
            Export CSV placeholder
          </button>
          <button className="primary" onClick={onStart} type="button">
            Start calling
          </button>
        </div>
      </div>

      <div className="metric-strip">
        <Metric label="Contacts" value={contactsTotal} />
        <Metric label="Calls logged" value={callsCompleted} />
        <Metric label="Goal" value={activeCampaign.goal} />
        <Metric label="Target" value={activeCampaign.targetMarket} />
      </div>

      <div className="overview-grid">
        <InfoBlock title="Script" items={activeCampaign.script} />
        <InfoBlock title="Key questions" items={activeCampaign.keyQuestions} />
        <InfoBlock title="Qualification criteria" items={activeCampaign.qualificationCriteria} />
        <InfoBlock title="SQL handoff" items={activeCampaign.handoffInstructions} />
      </div>
    </div>
  );
}

function CallingConsole({
  account,
  contact,
  contactHistory,
  note,
  onCreateSql,
  onLogCall,
  onNext,
  setNote,
  setSqlRank,
  setTaskText,
  sqlRank,
  sqls,
  taskText,
}: {
  account: (typeof accounts)[number];
  contact: (typeof contacts)[number];
  contactHistory: CallLog[];
  note: string;
  onCreateSql: () => void;
  onLogCall: (result: CallResult) => void;
  onNext: () => void;
  setNote: (value: string) => void;
  setSqlRank: (value: SqlRank) => void;
  setTaskText: (value: string) => void;
  sqlRank: SqlRank;
  sqls: SalesQualifiedLead[];
  taskText: string;
}) {
  const isSql = sqls.some((sql) => sql.contactId === contact.id);

  return (
    <div className="calling-grid">
      <section className="call-main">
        <div className="call-header">
          <div>
            <p className="eyebrow">Now calling</p>
            <h2>{contact.name}</h2>
            <p>
              {contact.title} at {account.name}
            </p>
          </div>
          <a className="call-link" href={createTelLink(contact.phone)}>
            Call {contact.phone}
          </a>
        </div>

        <div className="quick-actions" aria-label="Quick call logging">
          <button className="connected" onClick={() => onLogCall("Connected")} type="button">
            Connected
          </button>
          <button onClick={() => onLogCall("Not connected")} type="button">
            Not connected
          </button>
          <button onClick={() => onLogCall("Voicemail")} type="button">
            Voicemail
          </button>
          <button onClick={() => onLogCall("Skipped")} type="button">
            Skipped
          </button>
        </div>

        <div className="contact-layout">
          <section>
            <h3>Contact</h3>
            <dl className="details-list">
              <div>
                <dt>Email</dt>
                <dd>{contact.email}</dd>
              </div>
              <div>
                <dt>Location</dt>
                <dd>{contact.location}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>{contact.status}</dd>
              </div>
            </dl>
          </section>

          <section>
            <h3>Account</h3>
            <p>{account.notes}</p>
            <dl className="details-list">
              <div>
                <dt>Market</dt>
                <dd>{account.market}</dd>
              </div>
              <div>
                <dt>Size</dt>
                <dd>{account.size}</dd>
              </div>
            </dl>
          </section>
        </div>

        <section className="summary-panel">
          <h3>AI-style summary placeholder</h3>
          <p>{buildContactSummary(contact, account, contactHistory)}</p>
        </section>

        <section className="script-panel">
          <h3>Campaign script</h3>
          {activeCampaign.script.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </section>
      </section>

      <aside className="call-side">
        <label>
          Call note
          <textarea
            onChange={(event) => setNote(event.target.value)}
            placeholder="Short outcome note..."
            value={note}
          />
        </label>

        <label>
          Follow-up task
          <input
            onChange={(event) => setTaskText(event.target.value)}
            placeholder="Example: Send spec sheet"
            value={taskText}
          />
        </label>

        <div className="sql-box">
          <div>
            <h3>SQL handoff</h3>
            <p>Rank and create a lead when the contact meets the criteria.</p>
          </div>
          <select
            aria-label="SQL rank"
            onChange={(event) => setSqlRank(event.target.value as SqlRank)}
            value={sqlRank}
          >
            <option>Gold</option>
            <option>Silver</option>
            <option>Bronze</option>
          </select>
          <button disabled={isSql} onClick={onCreateSql} type="button">
            {isSql ? "SQL created" : "Create SQL"}
          </button>
        </div>

        <button className="secondary full" onClick={onNext} type="button">
          Next contact
        </button>

        <section>
          <h3>Call history</h3>
          <div className="history-list">
            {contactHistory.length === 0 ? (
              <p className="muted">No calls logged yet.</p>
            ) : (
              contactHistory.map((log) => (
                <article key={log.id}>
                  <strong>{log.result}</strong>
                  <span>{new Date(log.timestamp).toLocaleString()}</span>
                  {log.note && <p>{log.note}</p>}
                </article>
              ))
            )}
          </div>
        </section>
      </aside>
    </div>
  );
}

function Dashboard({
  metrics,
  sqls,
  tasks,
}: {
  metrics: {
    completed: number;
    connects: number;
    voicemails: number;
    skips: number;
    sqlCount: number;
    callsByUser: Array<(typeof users)[number] & { calls: number; connects: number; sqls: number; points: number }>;
  };
  sqls: SalesQualifiedLead[];
  tasks: FollowUpTask[];
}) {
  return (
    <div className="screen">
      <div>
        <p className="eyebrow">Team dashboard</p>
        <h2>Progress and leaderboard</h2>
      </div>

      <div className="metric-strip">
        <Metric label="Calls completed" value={metrics.completed} />
        <Metric label="Connects" value={metrics.connects} />
        <Metric label="Voicemails" value={metrics.voicemails} />
        <Metric label="Skips" value={metrics.skips} />
        <Metric label="SQLs" value={metrics.sqlCount} />
      </div>

      <div className="dashboard-grid">
        <section>
          <h3>Leaderboard</h3>
          <div className="leaderboard">
            {[...metrics.callsByUser]
              .sort((a, b) => b.points - a.points)
              .map((user, index) => (
                <article key={user.id}>
                  <span>{index + 1}</span>
                  <div>
                    <strong>{user.name}</strong>
                    <p>
                      {user.calls} calls, {user.connects} connects, {user.sqls} SQLs
                    </p>
                  </div>
                  <b>{user.points} pts</b>
                </article>
              ))}
          </div>
        </section>

        <section>
          <h3>Recent SQLs</h3>
          <div className="history-list">
            {sqls.map((sql) => {
              const contact = contacts.find((item) => item.id === sql.contactId);
              const account = accounts.find((item) => item.id === sql.accountId);

              return (
                <article key={sql.id}>
                  <strong>
                    {sql.rank} - {contact?.name}
                  </strong>
                  <span>{account?.name}</span>
                  <p>{sql.handoffNote}</p>
                </article>
              );
            })}
          </div>
        </section>

        <section>
          <h3>Open follow-ups</h3>
          <div className="history-list">
            {tasks
              .filter((task) => task.status === "Open")
              .map((task) => {
                const contact = contacts.find((item) => item.id === task.contactId);
                return (
                  <article key={task.id}>
                    <strong>{task.text}</strong>
                    <span>
                      {contact?.name} - {task.due}
                    </span>
                  </article>
                );
              })}
          </div>
        </section>
      </div>
    </div>
  );
}

function Database({
  callLogs,
  filteredContacts,
  search,
  setSearch,
  setStatusFilter,
  statusFilter,
}: {
  callLogs: CallLog[];
  filteredContacts: typeof contacts;
  search: string;
  setSearch: (value: string) => void;
  setStatusFilter: (value: string) => void;
  statusFilter: string;
}) {
  return (
    <div className="screen">
      <div className="database-header">
        <div>
          <p className="eyebrow">Database</p>
          <h2>Contacts and accounts</h2>
        </div>
        <div className="filters">
          <input
            aria-label="Search contacts"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, account, market..."
            value={search}
          />
          <select
            aria-label="Filter contacts"
            onChange={(event) => setStatusFilter(event.target.value)}
            value={statusFilter}
          >
            <option>All</option>
            <option>New</option>
            <option>Connected</option>
            <option>Not connected</option>
            <option>Voicemail</option>
            <option>Skipped</option>
          </select>
        </div>
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Account</th>
              <th>Title</th>
              <th>Phone</th>
              <th>Location</th>
              <th>Latest result</th>
            </tr>
          </thead>
          <tbody>
            {filteredContacts.map((contact) => {
              const account = accounts.find((item) => item.id === contact.accountId);
              const latest = callLogs.find((log) => log.contactId === contact.id);
              return (
                <tr key={contact.id}>
                  <td>
                    <strong>{contact.name}</strong>
                    <span>{contact.email}</span>
                  </td>
                  <td>{account?.name}</td>
                  <td>{contact.title}</td>
                  <td>{contact.phone}</td>
                  <td>{contact.location}</td>
                  <td>{latest?.result ?? contact.status}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function InfoBlock({ title, items }: { title: string; items: string[] }) {
  return (
    <section>
      <h3>{title}</h3>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
