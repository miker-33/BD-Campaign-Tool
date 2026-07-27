"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type {
  Account, AuditEvent, AuditSource, CallLog, CallResult, Campaign, CampaignContactState,
  CampaignData, CampaignOutcome, CampaignParticipant, Contact, PhoneType,
  SalesQualifiedLead, SqlRank, User,
} from "./lib/campaignTypes";
import { productionServices, type AppServices } from "./lib/appServices";
import type { CampaignImportResult } from "./lib/campaignImport";
import { applyCampaignEdit, participantsForCampaignEdit, type CampaignEditDraft } from "./lib/campaignEditing";
import {
  assignAccountsToCaller, assignmentAuditEvents, campaignCallers,
  campaignOutcomeAfterSql, campaignReadiness,
  canSubmitSql, contactsAvailableToCaller, createAuditEvent, effectiveCampaignOutcome,
  hasUnsavedCallChanges, isCampaignOwnerOrAdmin, prepareCallSave,
  reopenCampaignContact,
} from "./lib/workflow";
import {
  Callbacks, Calling, CampaignContactsGrid, Campaigns, Overview, Reports, Tasks, Training, Updates,
} from "./campaign-ui";

export type CampaignView = "campaigns" | "tasks" | "callbacks" | "updates" | "overview" | "campaignContacts" | "calling" | "dashboard" | "training";
type Leader = User & { calls: number; connects: number; sqls: number; points: number };

function byId<T extends { id: string }>(items: T[], id?: string) { return items.find((item) => item.id === id); }
function inCampaign(campaign: Campaign, contact: Contact) { return campaign.contactIds ? campaign.contactIds.includes(contact.id) : campaign.accountIds.includes(contact.accountId); }
function phoneOptions(contact: Contact) {
  return [
    contact.officePhone && { type: "Office" as PhoneType, number: contact.officePhone, extension: contact.officeExtension },
    contact.directPhone && { type: "Direct" as PhoneType, number: contact.directPhone },
    contact.mobilePhone && { type: "Mobile" as PhoneType, number: contact.mobilePhone },
    contact.otherPhone && { type: "Other" as PhoneType, number: contact.otherPhone },
  ].filter(Boolean) as { type: PhoneType; number: string; extension?: string }[];
}

export function calculateLeaderboard(logs: CallLog[], sqls: SalesQualifiedLead[], callers: User[], campaignId?: string): Leader[] {
  const points: Record<CallResult, number> = { Connected: 4, "Not Connected": 1, Voicemail: 2, "Invalid Number": 1, "No Action Required": 1 };
  return callers.map((user) => {
    const userLogs = logs.filter((log) => log.userId === user.id && (!campaignId || log.campaignId === campaignId));
    const userSqls = sqls.filter((sql) => sql.createdByUserId === user.id && (!campaignId || sql.campaignId === campaignId));
    return {
      ...user,
      calls: userLogs.length,
      connects: userLogs.filter((log) => log.result === "Connected").length,
      sqls: userSqls.length,
      points: userLogs.reduce((total, log) => total + points[log.result], 0) +
        userSqls.reduce((total, sql) => total + ({ Gold: 15, Silver: 10, Bronze: 5 }[sql.rank]), 0),
    };
  }).sort((a, b) => b.points - a.points);
}

export default function CampaignApp({ currentUser: initialUser, initialData, reviewMode = false, signOutPath, initialView = "campaigns", initialCampaignId, services = productionServices }: { currentUser: User; initialData: CampaignData; reviewMode?: boolean; signOutPath?: string; initialView?: CampaignView; initialCampaignId?: string; services?: AppServices }) {
  const { users } = initialData;
  const [accounts, setAccounts] = useState(initialData.accounts);
  const [campaigns, setCampaigns] = useState(() => initialData.campaigns.map((item) => ({ ...item, locked: !campaignReadiness(item, initialData.participants, initialData.contacts).ready })));
  const [participants, setParticipants] = useState(initialData.participants);
  const [contacts, setContacts] = useState(initialData.contacts);
  const [logs, setLogs] = useState(initialData.callLogs);
  const [tasks, setTasks] = useState(initialData.followUpTasks);
  const [sqls, setSqls] = useState(initialData.salesQualifiedLeads);
  const [updates, setUpdates] = useState(initialData.campaignUpdates);
  const [assignments, setAssignments] = useState(initialData.assignments);
  const [contactStates, setContactStates] = useState(initialData.campaignContactStates);
  const [auditEvents, setAuditEvents] = useState(initialData.auditEvents);
  const [reviewUserId, setReviewUserId] = useState(initialUser.id);
  const currentUser = reviewMode ? byId(users, reviewUserId) ?? initialUser : initialUser;
  const isolatedMode = reviewMode || services.mode === "review";
  const [view, setView] = useState<CampaignView>(initialView);
  const [campaignId, setCampaignId] = useState(initialCampaignId ?? campaigns[0].id);
  const [hasCampaignContext, setHasCampaignContext] = useState(Boolean(initialCampaignId) || ["overview", "campaignContacts", "calling", "updates"].includes(initialView));
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [gridPreset, setGridPreset] = useState("All Campaign Contacts");
  const [accountIndex, setAccountIndex] = useState(0);
  const [contactId, setContactId] = useState("");
  const [phoneType, setPhoneType] = useState<PhoneType>("Office");
  const [note, setNote] = useState("");
  const [selectedOutcome, setSelectedOutcome] = useState<CallResult | undefined>();
  const [callbackRequired, setCallbackRequired] = useState(false);
  const [initialCallbackRequired, setInitialCallbackRequired] = useState(false);
  const [savingCall, setSavingCall] = useState(false);
  const savingRef = useRef(false);
  const [savedNotice, setSavedNotice] = useState("");
  const [queueNotice, setQueueNotice] = useState("");
  const [simulationNotice, setSimulationNotice] = useState("");
  const [showSql, setShowSql] = useState(false);
  const [sqlRank, setSqlRank] = useState<SqlRank>("Silver");
  const [sqlOpportunity, setSqlOpportunity] = useState("");
  const [sqlNotes, setSqlNotes] = useState("");
  const [sqlOwnerId, setSqlOwnerId] = useState("");
  const [selectedTaskId, setSelectedTaskId] = useState("");
  const [notice, setNotice] = useState("");

  const campaign = byId(campaigns, campaignId) ?? campaigns[0];
  const campaignAccounts = campaign.accountIds.map((id) => byId(accounts, id)).filter(Boolean) as Account[];
  const account = campaignAccounts[accountIndex] ?? campaignAccounts[0];
  const rawAccountContacts = account ? contacts.filter((item) => item.accountId === account.id && inCampaign(campaign, item)) : [];
  const managerAccess = isCampaignOwnerOrAdmin(currentUser, campaign);
  const stateFor = (id: string) => contactStates.find((item) => item.campaignId === campaign.id && item.contactId === id);
  const queueContacts = (items: Contact[]) => managerAccess
    ? items.filter((item) => {
        const state = stateFor(item.id);
        return state?.callbackRequired || ["Not Called", "Not Connected", "Voicemail"].includes(effectiveCampaignOutcome(state));
      })
    : contactsAvailableToCaller(items, contactStates, currentUser.id, assignments, campaign.id);
  const queuedContacts = queueContacts(rawAccountContacts);
  const manuallyOpened = contactId ? rawAccountContacts.find((item) => item.id === contactId) : undefined;
  const availableContacts = (manuallyOpened && !queuedContacts.some((item) => item.id === manuallyOpened.id) ? [manuallyOpened, ...queuedContacts] : queuedContacts)
    .map((item) => ({ ...item, campaignOutcome: effectiveCampaignOutcome(stateFor(item.id)), callbackRequired: Boolean(stateFor(item.id)?.callbackRequired) }));
  const contact = byId(availableContacts, contactId) ?? availableContacts[0];
  const phones = contact ? phoneOptions(contact) : [];
  const selectedPhone = phones.find((phone) => phone.type === phoneType) ?? phones[0];
  const callers = campaignCallers(campaign.id, participants, users);
  const followupUsers = participants.filter((item) => item.campaignId === campaign.id && item.participationType === "Follow-up Assignee" && item.active).map((item) => byId(users, item.userId)).filter(Boolean) as User[];
  const campaignUpdates = updates.filter((item) => item.campaignId === campaign.id).sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
  const allCallers = useMemo(() => {
    const ids = new Set(participants.filter((item) => item.participationType === "Caller" && item.active && item.includedInCallerLeaderboard).map((item) => item.userId));
    return users.filter((user) => ids.has(user.id));
  }, [participants, users]);
  const dirty = hasUnsavedCallChanges({ selectedOutcome, note, callbackRequired, initialCallbackRequired });

  useEffect(() => {
    if (!contact) return;
    const required = Boolean(stateFor(contact.id)?.callbackRequired);
    // The selected record is the external identity for this draft form.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCallbackRequired(required);
    setInitialCallbackRequired(required);
    setSelectedOutcome(undefined);
    setNote("");
    setSavedNotice("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contact?.id, campaign.id]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function routeFor(next: CampaignView, nextCampaignId = campaignId) {
    if (next === "campaigns") return "/campaigns";
    if (["overview", "campaignContacts", "calling", "updates"].includes(next)) {
      const leaf = ({ overview: "", campaignContacts: "/accounts-contacts", calling: "/calling", updates: "/updates" } as Record<string, string>)[next];
      return `/campaigns/${nextCampaignId}${leaf}`;
    }
    if (next === "dashboard" && hasCampaignContext) return `/campaigns/${nextCampaignId}/reports`;
    return `/${next}`;
  }
  function navigate(next: CampaignView, nextCampaignId = campaignId) { setView(next); setMobileNavOpen(false); if (typeof window !== "undefined") window.history.pushState({}, "", routeFor(next, nextCampaignId)); }
  function confirmDiscard() { return !dirty || window.confirm("You have unsaved call changes. Continue and discard them?"); }
  function resetCallForm() { setSelectedOutcome(undefined); setNote(""); setSavedNotice(""); setShowSql(false); }
  function selectContact(id: string) { if (!confirmDiscard()) return; setContactId(id); const next = byId(contacts, id); setPhoneType(next ? phoneOptions(next)[0]?.type ?? "Office" : "Office"); resetCallForm(); }
  function openCampaign(next: Campaign) { setCampaignId(next.id); setHasCampaignContext(true); setAccountIndex(0); setContactId(""); setNotice(""); navigate("overview", next.id); }
  function startCalling() {
    if (!campaignReadiness(campaign, participants, contacts).ready) { navigate("overview"); return; }
    const firstAccount = campaignAccounts.findIndex((candidate) => queueContacts(contacts.filter((item) => item.accountId === candidate.id && inCampaign(campaign, item))).length > 0);
    setAccountIndex(Math.max(0, firstAccount)); setContactId(""); setHasCampaignContext(true); navigate("calling");
  }
  function openGrid(preset?: string) { setGridPreset(preset ?? (managerAccess ? "All Campaign Contacts" : "My Calling List")); setHasCampaignContext(true); navigate("campaignContacts"); }
  function openContactInCalling(id: string) { const selected = byId(contacts, id); if (!selected) return; setAccountIndex(Math.max(0, campaign.accountIds.indexOf(selected.accountId))); setContactId(id); setPhoneType(phoneOptions(selected)[0]?.type ?? "Office"); setHasCampaignContext(true); navigate("calling"); }
  function openCallbackInCalling(nextCampaignId: string, nextContactId: string) {
    const nextCampaign = byId(campaigns, nextCampaignId); const selected = byId(contacts, nextContactId); if (!nextCampaign || !selected) return;
    setCampaignId(nextCampaign.id); setAccountIndex(Math.max(0, nextCampaign.accountIds.indexOf(selected.accountId))); setContactId(selected.id); setPhoneType(phoneOptions(selected)[0]?.type ?? "Office"); setHasCampaignContext(true); navigate("calling", nextCampaign.id);
  }
  function nextContact(force = false) {
    if (!force && !confirmDiscard()) return;
    const currentPosition = availableContacts.findIndex((item) => item.id === contact?.id);
    const next = availableContacts[currentPosition + 1];
    if (next) { setContactId(next.id); setPhoneType(phoneOptions(next)[0]?.type ?? "Office"); resetCallForm(); setQueueNotice(""); return; }
    for (let index = accountIndex + 1; index < campaignAccounts.length; index += 1) {
      const candidates = queueContacts(contacts.filter((item) => item.accountId === campaignAccounts[index].id && inCampaign(campaign, item)));
      if (candidates.length) { setAccountIndex(index); setContactId(candidates[0].id); setPhoneType(phoneOptions(candidates[0])[0]?.type ?? "Office"); resetCallForm(); setQueueNotice(""); return; }
    }
    setQueueNotice("You have reached the end of the available campaign calling queue.");
  }

  function updateContactState(targetId: string, changes: Partial<Pick<CampaignContactState, "campaignOutcome" | "callbackRequired">>, source: AuditSource, timestamp = new Date().toISOString(), targetCampaignId = campaign.id) {
    const selected = byId(contacts, targetId); if (!selected) return;
    const previous = contactStates.find((item) => item.campaignId === targetCampaignId && item.contactId === targetId);
    setContactStates((items) => {
      const existing = items.find((item) => item.campaignId === targetCampaignId && item.contactId === targetId);
      if (existing) return items.map((item) => item.id === existing.id ? { ...item, ...changes, updatedAt: timestamp } : item);
      return [...items, { id: `campaign-contact-${crypto.randomUUID()}`, campaignId: targetCampaignId, contactId: targetId, campaignOutcome: changes.campaignOutcome ?? "Not Called", callbackRequired: changes.callbackRequired ?? false, updatedAt: timestamp }];
    });
    const nextEvents: AuditEvent[] = [];
    for (const [field, newValue] of Object.entries(changes)) {
      const prior = field === "callbackRequired" ? previous?.callbackRequired ?? false : previous?.campaignOutcome ?? "Not Called";
      if (String(prior) !== String(newValue)) nextEvents.push(createAuditEvent({ campaignId: targetCampaignId, accountId: selected.accountId, contactId: targetId, fieldChanged: field === "campaignOutcome" ? "Campaign Outcome" : "Callback Required", previousValue: String(prior), newValue: String(newValue), userId: currentUser.id, source, timestamp }));
    }
    if (nextEvents.length) setAuditEvents((items) => [...nextEvents, ...items]);
  }

  function persistCall(result: CallResult, callback: boolean, callNote: string, timestamp: string) {
    if (!contact || !account || !selectedPhone) return false;
    const prepared = prepareCallSave({ id: `${reviewMode ? "review-" : ""}call-${crypto.randomUUID()}`, campaignId: campaign.id, accountId: account.id, contactId: contact.id, userId: currentUser.id, phoneType: selectedPhone.type, phoneNumber: selectedPhone.number, result, note: callNote, callbackRequired: callback, timestamp, existingOutcome: effectiveCampaignOutcome(stateFor(contact.id)), advance: false });
    setLogs((items) => [...prepared.callLogs, ...items]);
    updateContactState(contact.id, { campaignOutcome: prepared.campaignOutcome, callbackRequired: prepared.callbackRequired }, "Calling Screen", timestamp);
    return true;
  }

  async function saveCall(advance: boolean) {
    if (savingRef.current || !selectedOutcome || !contact || !selectedPhone) return;
    savingRef.current = true; setSavingCall(true); setSavedNotice("");
    const timestamp = new Date().toISOString();
    try {
      if (!persistCall(selectedOutcome, callbackRequired, note, timestamp)) return;
      setInitialCallbackRequired(callbackRequired);
      setSelectedOutcome(undefined); setNote("");
      setSavedNotice("Saved");
      if (isolatedMode) setSimulationNotice("Call saved in this review session only. No external system was updated.");
      if (advance) window.setTimeout(() => nextContact(true), 0);
    } finally {
      savingRef.current = false; setSavingCall(false);
    }
  }

  function openSql() { if (!contact || !account) return; setSqlNotes(note); setSqlOpportunity(""); setSqlOwnerId(followupUsers[0]?.id ?? campaign.ownerId); setSqlRank("Silver"); setShowSql(true); }
  function submitSql() {
    if (savingRef.current || !contact || !account || !selectedPhone || !sqlOpportunity.trim() || !canSubmitSql({ additionalNotes: sqlNotes })) return;
    savingRef.current = true; setSavingCall(true);
    const timestamp = new Date().toISOString();
    const sql: SalesQualifiedLead = { id: `${reviewMode ? "review-" : ""}sql-${crypto.randomUUID()}`, campaignId: campaign.id, accountId: account.id, contactId: contact.id, createdByUserId: currentUser.id, assignedUserId: sqlOwnerId || campaign.ownerId, rank: sqlRank, opportunityNeed: sqlOpportunity.trim(), additionalNotes: sqlNotes.trim(), createdAt: timestamp };
    const callNote = note.trim() || sqlNotes.trim();
    persistCall("Connected", callbackRequired, callNote, timestamp);
    setSqls((items) => [sql, ...items]);
    updateContactState(contact.id, { campaignOutcome: campaignOutcomeAfterSql(effectiveCampaignOutcome(stateFor(contact.id)), sqlRank), callbackRequired }, "Calling Screen", timestamp);
    setShowSql(false); setSqlNotes(""); setSqlOpportunity(""); setSelectedOutcome(undefined); setNote(""); setInitialCallbackRequired(callbackRequired); setSavedNotice("Saved");
    if (isolatedMode) setSimulationNotice("SQL and one connected call saved in this review session only.");
    savingRef.current = false; setSavingCall(false);
  }

  function setGridCallback(id: string, required: boolean, targetCampaignId = campaign.id) { updateContactState(id, { callbackRequired: required }, "Campaign Grid", new Date().toISOString(), targetCampaignId); }
  function reopenContact(id: string) { updateContactState(id, { campaignOutcome: reopenCampaignContact() }, "Campaign Grid"); }
  function bulkAssignAccounts(accountIds: string[], callerId?: string) { const timestamp = new Date().toISOString(); setAuditEvents((items) => [...assignmentAuditEvents(campaign.id, accountIds, contacts, assignments, callerId, currentUser.id, "Bulk Assignment", timestamp), ...items]); setAssignments((items) => assignAccountsToCaller(items, campaign.id, accountIds, callerId, currentUser.id, timestamp)); return { accountsUpdated: accountIds.length, contactsUpdated: contacts.filter((item) => accountIds.includes(item.accountId)).length, errors: 0, skipped: 0 }; }
  async function saveCampaignEdit(draft: CampaignEditDraft) {
    if (currentUser.role !== "System Admin") throw new Error("Only System Admin users can edit campaigns.");
    if (isolatedMode) { const nextParticipants = participantsForCampaignEdit(campaign.id, participants, draft); const updated = applyCampaignEdit(campaign, draft); updated.locked = !campaignReadiness(updated, nextParticipants, contacts).ready; setCampaigns((items) => items.map((item) => item.id === campaign.id ? updated : item)); setParticipants((items) => [...nextParticipants, ...items.filter((item) => item.campaignId !== campaign.id)]); setNotice("Campaign updated"); return; }
    const response = await fetch(`/api/admin/campaigns/${encodeURIComponent(campaign.id)}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(draft) });
    const result = await response.json() as { campaign?: Campaign; participants?: CampaignParticipant[]; error?: string };
    if (!response.ok || !result.campaign || !result.participants) throw new Error(result.error ?? "Campaign changes could not be saved.");
    setCampaigns((items) => items.map((item) => item.id === campaign.id ? result.campaign! : item)); setParticipants((items) => [...result.participants!, ...items.filter((item) => item.campaignId !== campaign.id)]); setNotice("Campaign updated");
  }
  function campaignCreated(result: CampaignImportResult) {
    const mergeById = <T extends { id: string }>(current: T[], incoming: T[]) => [...incoming, ...current.filter((item) => !incoming.some((next) => next.id === item.id))];
    setCampaigns((items) => [result.campaign, ...items]); setAccounts((items) => mergeById(items, result.accounts)); setContacts((items) => mergeById(items, result.contacts)); setParticipants((items) => [...result.participants, ...items]);
    const timestamp = new Date().toISOString();
    setContactStates((items) => [...result.contacts.map((item) => ({ id: `campaign-contact-${crypto.randomUUID()}`, campaignId: result.campaign.id, contactId: item.id, campaignOutcome: "Not Called" as CampaignOutcome, callbackRequired: false, updatedAt: timestamp })), ...items]);
  }
  function resetReviewData() { setAccounts(initialData.accounts); setCampaigns(initialData.campaigns); setParticipants(initialData.participants); setContacts(initialData.contacts); setLogs(initialData.callLogs); setTasks(initialData.followUpTasks); setSqls(initialData.salesQualifiedLeads); setUpdates(initialData.campaignUpdates); setAssignments(initialData.assignments); setContactStates(initialData.campaignContactStates); setAuditEvents(initialData.auditEvents); resetCallForm(); setSimulationNotice("Review data restored."); }

  const shared = { accounts, contacts, users, campaigns, tasks, sqls, logs, updates, participants, currentUser, reviewMode, assignments, contactStates, auditEvents };
  const mainNavigation: [CampaignView, string][] = [["campaigns", "Campaigns"], ["tasks", "Tasks"], ["callbacks", "Callback List"], ["dashboard", "Reports"], ["training", "Training"]];
  const campaignNavigation: [CampaignView, string][] = [["overview", "Overview"], ["campaignContacts", "Accounts & Contacts"], ["calling", "Calling"], ["updates", "Updates"], ["dashboard", "Campaign Report"]];
  const reviewUsers = users.filter((user) => ["review-user-owner", "review-user-campaign-owner", "review-user-caller-1", "review-user-caller-2", "review-user-followup-1"].includes(user.id));

  return <main className={`application-root ${reviewMode ? "has-review-banner" : ""}`}>
    {reviewMode && <div className="demo-banner review-banner"><div className="review-notice"><strong>REVIEW MODE</strong><span>Sample data only. Calls and external updates are simulated.</span></div><div className="review-controls"><label><span>Review as</span><select value={reviewUserId} onChange={(event) => { setReviewUserId(event.target.value); setContactId(""); setHasCampaignContext(false); navigate("campaigns"); }}>{reviewUsers.map((user) => <option value={user.id} key={user.id}>{user.name}</option>)}</select></label><button type="button" className="button secondary compact" onClick={resetReviewData}>Reset Review Data</button></div></div>}
    <button type="button" className="mobile-nav-toggle" aria-expanded={mobileNavOpen} aria-controls="application-sidebar" onClick={() => setMobileNavOpen((open) => !open)}>☰ Menu</button>
    <div className="app-shell"><aside id="application-sidebar" className={`sidebar ${mobileNavOpen ? "mobile-open" : ""}`}><div className="brand-block"><p className="eyebrow">Mammoth Equipment</p><h1>BD Campaign Tool</h1><p>Campaigns, calls and follow-up</p></div><nav className="nav-list" aria-label="Application navigation"><div className="nav-group"><p>Main workspace</p>{mainNavigation.map(([id, label]) => <button type="button" className={view === id && !(id === "dashboard" && hasCampaignContext) ? "active" : ""} key={id} onClick={() => navigate(id)}>{label}{id === "callbacks" && contactStates.some((item) => item.callbackRequired) ? <span className="nav-count">Required</span> : null}</button>)}</div>{hasCampaignContext && <div className="nav-group campaign-nav"><div className="campaign-nav-title"><span>Current campaign</span><strong>{campaign.name}</strong></div>{campaignNavigation.map(([id, label]) => <button type="button" className={view === id ? "active" : ""} key={id} onClick={() => id === "calling" ? startCalling() : id === "campaignContacts" ? openGrid() : navigate(id)}>{label}</button>)}</div>}</nav><div className="agent-card"><span className="avatar">{currentUser.name[0]}</span><div><strong>{currentUser.name}</strong><p>{currentUser.role}</p>{reviewMode ? <span>Review role</span> : signOutPath ? <a href={signOutPath}>Sign out</a> : null}</div></div></aside>
      <section className="workspace" onClick={() => mobileNavOpen && setMobileNavOpen(false)}>
        {view === "campaigns" && <Campaigns campaigns={campaigns} contacts={contacts} accounts={accounts} participants={participants} users={users} leaders={calculateLeaderboard(logs, sqls, allCallers)} currentUser={currentUser} reviewMode={reviewMode} onOpen={openCampaign} onCreated={campaignCreated} />}
        {view === "tasks" && <Tasks {...shared} selectedTaskId={selectedTaskId} setSelectedTaskId={setSelectedTaskId} setTasks={setTasks} />}
        {view === "callbacks" && <Callbacks {...shared} onCall={openCallbackInCalling} onClear={(targetCampaignId: string, id: string) => setGridCallback(id, false, targetCampaignId)} />}
        {view === "updates" && <Updates campaign={campaign} updates={campaignUpdates} users={users} currentUser={currentUser} setUpdates={setUpdates} />}
        {view === "overview" && <Overview {...shared} campaign={campaign} campaignUpdates={campaignUpdates} notice={notice} onBack={() => navigate("campaigns")} onStart={startCalling} onOpenGrid={openGrid} onSaveCampaign={saveCampaignEdit} />}
        {view === "campaignContacts" && <CampaignContactsGrid {...shared} campaign={campaign} initialView={gridPreset} onBack={() => navigate("overview")} onBulkAssign={bulkAssignAccounts} onOpenCalling={openContactInCalling} onCallbackChange={setGridCallback} onReopen={reopenContact} />}
        {view === "calling" && account && contact && <Calling account={account} accountIndex={accountIndex} accountTotal={campaignAccounts.length} assignments={assignments} campaign={campaign} contact={contact} contacts={availableContacts} isolatedMode={isolatedMode} logs={logs} note={note} selectedOutcome={selectedOutcome} callbackRequired={callbackRequired} saving={savingCall} savedNotice={savedNotice} onOutcomeChange={setSelectedOutcome} onCallbackChange={setCallbackRequired} onSave={() => void saveCall(false)} onSaveNext={() => void saveCall(true)} onMove={(amount) => { if (!confirmDiscard()) return; setAccountIndex(Math.max(0, Math.min(accountIndex + amount, campaignAccounts.length - 1))); setContactId(""); resetCallForm(); }} onNext={() => nextContact()} onSelect={selectContact} onSimulate={() => setSimulationNotice("Simulated call connected. Select an outcome and save; no real call was placed.")} openSql={openSql} phoneType={phoneType} phones={phones} queueNotice={queueNotice} selectedPhone={selectedPhone} setNote={setNote} setPhoneType={setPhoneType} showSql={showSql} setShowSql={setShowSql} sqlRank={sqlRank} setSqlRank={setSqlRank} sqlOpportunity={sqlOpportunity} setSqlOpportunity={setSqlOpportunity} sqlNotes={sqlNotes} setSqlNotes={setSqlNotes} sqlOwnerId={sqlOwnerId} setSqlOwnerId={setSqlOwnerId} followupUsers={followupUsers} submitSql={submitSql} simulationNotice={simulationNotice} users={users} />}
        {view === "dashboard" && <Reports {...shared} leaders={calculateLeaderboard(logs, sqls, callers, campaign.id)} campaign={campaign} onCampaignChange={(id: string) => { setCampaignId(id); setHasCampaignContext(true); }} />}
        {view === "training" && <Training onNavigate={navigate} onCampaign={() => { setHasCampaignContext(true); navigate("overview"); }} />}
      </section>
    </div>
  </main>;
}
