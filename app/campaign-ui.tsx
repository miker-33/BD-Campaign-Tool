"use client";

/* eslint-disable @typescript-eslint/no-unused-expressions -- Set membership is updated with concise add/delete branches in controlled selection handlers. */

import { useEffect, useRef, useState } from "react";
import type {
  Account, AuditEvent, CallLog, CallResult, CallStatus, Campaign, CampaignContactState,
  CampaignParticipant, CampaignUpdate, Contact, FollowUpTask, PhoneType, RecordAssignment,
  SalesQualifiedLead, ScheduledCallback, SqlRank, TaskPriority, TaskType, UpdateCategory, User,
} from "./lib/campaignTypes";
import { contactName } from "./lib/campaignTypes";
import {
  campaignEditDraft, campaignStatusOptions, productSmeContactMethods, validateCampaignEdit,
  type CampaignEditDraft,
} from "./lib/campaignEditing";
import {
  IMPORT_CHUNK_SIZE, MAX_IMPORT_FILE_BYTES, PREVIEW_PAGE_SIZE,
  analyzeImportRowsAsync, csvTemplate, emptyImportSummary, parseCsvAsync, rejectedRowsCsv,
  type CampaignImportResult, type CampaignSetupDetails, type CampaignSetupTeam,
  type CsvColumn, type ImportProgress, type ImportRow, type ImportStage, type ImportSummary,
} from "./lib/campaignImport";
import { createTelLink } from "./lib/integrations";
import {
  accountAssigneeId, callbackIsOverdue, callStatuses, canEditCallingFields,
  canManageAccountAssignments, canSubmitSql, effectiveCallbackStatus, effectiveCallStatus,
  campaignReadiness, inheritedCallerId, sqlStatusForContact,
} from "./lib/workflow";
import type { CampaignView } from "./campaign-app";

export type Leader = User & { calls: number; connects: number; sqls: number; points: number };

const NOW = new Date("2026-07-13T14:00:00");
const TODAY = "2026-07-13";
const taskTypes: TaskType[] = ["Send product information", "Send pricing", "Prepare quote", "Book meeting", "Schedule site visit", "Review technical requirements", "Contact customer", "Provide application recommendation", "Follow up on trial", "Verify Account information", "Verify Contact information", "Other"];
const updateCategories: UpdateCategory[] = ["General Update", "Product Information", "SME Answer", "Calling Guidance", "Pricing", "Objection Handling", "Question", "Account Update"];

function byId<T extends { id: string }>(items: T[], id?: string) { return items.find((item) => item.id === id); }
function inCampaign(campaign: Campaign, contact: Contact) { return campaign.contactIds ? campaign.contactIds.includes(contact.id) : campaign.accountIds.includes(contact.accountId); }
function isOverdue(task: FollowUpTask) { return !["Completed", "Cancelled"].includes(task.status) && task.dueDate < TODAY; }
function userName(users: User[], id?: string) { return byId(users, id)?.name ?? "Unassigned"; }
function accountName(accounts: Account[], id?: string) { return byId(accounts, id)?.name ?? "—"; }
function contactLabel(contacts: Contact[], id?: string) { const contact = byId(contacts, id); return contact ? contactName(contact) : "—"; }
function phoneOptions(contact: Contact) {
  return [
    contact.officePhone && { type: "Office" as PhoneType, number: contact.officePhone, extension: contact.officeExtension },
    contact.directPhone && { type: "Direct" as PhoneType, number: contact.directPhone },
    contact.mobilePhone && { type: "Mobile" as PhoneType, number: contact.mobilePhone },
    contact.otherPhone && { type: "Other" as PhoneType, number: contact.otherPhone },
  ].filter(Boolean) as { type: PhoneType; number: string; extension?: string }[];
}

export function StatusBadge({ text }: { text: string }) {
  return <span className={`status-badge badge-${text.toLowerCase().replaceAll(" ", "-")}`}>{text}</span>;
}

export function Button({ variant = "secondary", compact = false, className = "", type = "button", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "tertiary" | "success" | "warning" | "danger"; compact?: boolean }) {
  return <button type={type} className={`button ${variant} ${compact ? "compact" : ""} ${className}`.trim()} {...props} />;
}

export function PageHeader({ eyebrow, title, copy, action }: { eyebrow: string; title: string; copy?: string; action?: React.ReactNode }) {
  return <header className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2>{copy && <p className="page-copy">{copy}</p>}</div>{action && <div className="page-actions">{action}</div>}</header>;
}

export function CampaignContextHeader({ campaign, users, readinessReady, backLabel = "All campaigns", onBack, action }: { campaign: Campaign; users: User[]; readinessReady?: boolean; backLabel?: string; onBack?: () => void; action?: React.ReactNode }) {
  return <section className="campaign-context-header">
    <div className="context-main">{onBack && <Button variant="tertiary" compact className="back-label" onClick={onBack}>← {backLabel}</Button>}<div className="context-title"><div><p className="eyebrow">Current campaign</p><h2>{campaign.name}</h2></div><StatusBadge text={campaign.status} /></div><p>{campaign.summary}</p></div>
    <dl className="context-facts"><div><dt>Readiness</dt><dd><StatusBadge text={(readinessReady ?? !campaign.locked) ? "Ready" : "Locked"} /></dd></div><div><dt>Owner</dt><dd>{userName(users, campaign.ownerId)}</dd></div><div><dt>Expected start</dt><dd>{campaign.expectedStartDate || "Not set"}</dd></div><div><dt>Target market</dt><dd>{campaign.targetMarket}</dd></div></dl>
    {action && <div className="context-actions">{action}</div>}
  </section>;
}

export function EmptyState({ title, copy, action }: { title: string; copy: string; action?: React.ReactNode }) {
  return <div className="empty-state"><div aria-hidden="true">◎</div><h3>{title}</h3><p>{copy}</p>{action}</div>;
}

export function Tabs({ values, value, setValue, label = "View options" }: { values: string[]; value: string; setValue: (value: string) => void; label?: string }) {
  return <div className="tabs" role="tablist" aria-label={label}>{values.map((item) => <Button role="tab" aria-selected={value === item} variant="tertiary" className={value === item ? "active" : ""} key={item} onClick={() => setValue(item)}>{item}</Button>)}</div>;
}

export function SelectField({ label, value, set, options, allLabel = "All" }: { label: string; value: string; set: (value: string) => void; options: [string, string][]; allLabel?: string }) {
  return <label>{label}<select value={value} onChange={(event) => set(event.target.value)}><option value="All">{allLabel}</option>{options.map(([id, name]) => <option value={id} key={id}>{name}</option>)}</select></label>;
}

export function Drawer({ open, title, eyebrow, children, footer, onClose, wide = false }: { open: boolean; title: string; eyebrow?: string; children: React.ReactNode; footer?: React.ReactNode; onClose: () => void; wide?: boolean }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement as HTMLElement;
    const timer = window.setTimeout(() => panelRef.current?.focus(), 0);
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") onCloseRef.current(); };
    document.addEventListener("keydown", closeOnEscape);
    return () => { window.clearTimeout(timer); document.removeEventListener("keydown", closeOnEscape); openerRef.current?.focus(); };
  }, [open]);
  if (!open) return null;
  return <div className="drawer-layer"><button type="button" className="drawer-scrim" aria-label={`Close ${title}`} onClick={onClose} /><section className={`drawer ${wide ? "drawer-wide" : ""}`} role="dialog" aria-modal="true" aria-label={title} ref={panelRef} tabIndex={-1}><header><div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h2>{title}</h2></div><Button variant="tertiary" compact className="drawer-close" aria-label={`Close ${title}`} onClick={onClose}>×</Button></header><div className="drawer-body">{children}</div>{footer && <footer>{footer}</footer>}</section></div>;
}

function Metric({ label, value, note }: { label: string; value: string | number; note?: string }) { return <div className="metric"><span>{label}</span><strong>{value}</strong>{note && <small>{note}</small>}</div>; }

export function Campaigns({ campaigns, contacts, accounts, participants, users, leaders, currentUser, reviewMode, onOpen, onCreated }: { campaigns: Campaign[]; contacts: Contact[]; accounts: Account[]; participants: CampaignParticipant[]; users: User[]; leaders: Leader[]; currentUser: User; reviewMode: boolean; onOpen: (campaign: Campaign) => void; onCreated: (result: CampaignImportResult) => void }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [readiness, setReadiness] = useState("All");
  const [wizardOpen, setWizardOpen] = useState(false);
  const ready = (campaign: Campaign) => campaignReadiness(campaign, participants, contacts).ready;
  const filtered = campaigns.filter((campaign) => `${campaign.name} ${campaign.targetMarket} ${userName(users, campaign.ownerId)}`.toLowerCase().includes(search.toLowerCase()) && (status === "All" || campaign.status === status) && (readiness === "All" || (readiness === "Ready") === ready(campaign)));
  const counts = { all: campaigns.length, active: campaigns.filter((item) => item.status === "Active").length, ready: campaigns.filter(ready).length, locked: campaigns.filter((item) => !ready(item)).length };
  const canCreate = currentUser.role === "System Admin" && !reviewMode;
  return <div className="screen"><PageHeader eyebrow="Campaign management" title="Campaigns" copy="Find a campaign, confirm readiness and move directly into the work." action={canCreate ? <Button variant="primary" onClick={() => setWizardOpen(true)}>+ New Campaign</Button> : undefined} />
    <details className="campaign-help panel"><summary>How to Set Up a Campaign</summary><div className="help-grid"><ol><li>Create the campaign and add its objective and instructions.</li><li>Download the CSV template and add your accounts and contacts.</li><li>Upload the completed CSV.</li><li>Review warnings, duplicates and missing information.</li><li>Assign the owner, callers, local reps and SMEs.</li><li>Save as a draft or submit it for approval.</li><li>Once approved, activate the campaign for callers.</li></ol><div><p><strong>CSV tips</strong></p><ul><li>Each row represents one contact. Repeat the account name for multiple contacts.</li><li>Accounts without contacts can still be uploaded.</li><li>Keep office number, extension, direct number and mobile number separate.</li><li>The imported records become the working database; the CSV is not the permanent database.</li></ul></div></div></details>
    {wizardOpen && <CampaignSetupWizard open users={users} currentUser={currentUser} onClose={() => setWizardOpen(false)} onCreated={(result) => { onCreated(result); setWizardOpen(false); }} />}
    <div className="compact-kpis"><Metric label="All campaigns" value={counts.all} /><Metric label="Active" value={counts.active} /><Metric label="Ready to call" value={counts.ready} /><Metric label="Locked" value={counts.locked} /></div>
    <section className="filter-bar"><label className="search-field">Search campaigns<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Campaign, market or owner" /></label><SelectField label="Status" value={status} set={setStatus} options={["Draft", "Pending Approval", "Approved", "Active", "Completed"].map((item) => [item, item])} /><SelectField label="Readiness" value={readiness} set={setReadiness} options={[["Ready", "Ready"], ["Locked", "Locked"]]} /><Button variant="tertiary" onClick={() => { setSearch(""); setStatus("All"); setReadiness("All"); }}>Clear filters</Button></section>
    <section className="panel"><div className="section-heading"><div><h3>Campaign list</h3><p>{filtered.length} of {campaigns.length} campaigns</p></div></div>{filtered.length ? <div className="table-scroll"><table className="campaign-table"><thead><tr><th>Campaign</th><th>Target market</th><th>Status / readiness</th><th>Start date</th><th>Owner</th><th>Size</th><th><span className="sr-only">Action</span></th></tr></thead><tbody>{filtered.map((campaign) => <tr key={campaign.id} className={campaign.status === "Active" ? "active-row" : ""} onDoubleClick={() => onOpen(campaign)}><td><strong>{campaign.name}</strong><span className="row-note">{campaign.launchNotes}</span></td><td>{campaign.targetMarket}</td><td><div className="badge-stack"><StatusBadge text={campaign.status} /><StatusBadge text={ready(campaign) ? "Ready" : "Locked"} /></div></td><td>{campaign.expectedStartDate || "Not set"}</td><td>{userName(users, campaign.ownerId)}</td><td>{campaign.accountCount ?? campaign.accountIds.filter((id) => byId(accounts, id)).length} accounts<span>{campaign.contactCount ?? contacts.filter((contact) => inCampaign(campaign, contact)).length} contacts</span></td><td><Button variant="primary" compact onClick={() => onOpen(campaign)}>Open</Button></td></tr>)}</tbody></table></div> : <EmptyState title="No campaigns match" copy="Clear one or more filters to see the campaign list." action={<Button onClick={() => { setSearch(""); setStatus("All"); setReadiness("All"); }}>Clear filters</Button>} />}</section>
    <section className="panel secondary-panel"><div className="section-heading"><div><p className="eyebrow">Caller performance</p><h3>Caller leaderboard</h3></div><p className="points-help" title="Connected 4 pts · Voicemail 2 pts · Other completed calls 1 pt · SQLs 5–15 pts">How points work ⓘ</p></div><div className="leaderboard-table"><div className="leaderboard-header"><span>Rank</span><span>Caller</span><span>Calls</span><span>Connects</span><span>SQLs</span><span>Points</span></div>{leaders.map((leader, index) => <div className="leaderboard-row" key={leader.id}><span className={`rank rank-${index + 1}`}>{index + 1}</span><strong>{leader.name}</strong><span>{leader.calls}</span><span>{leader.connects}</span><span>{leader.sqls}</span><b>{leader.points}</b></div>)}</div></section>
  </div>;
}

const wizardSteps = ["Campaign Details", "Upload Contact List", "Review and Fix Data", "Assign Team", "Review and Save"];
const previewColumns: CsvColumn[] = ["account_name", "website", "first_name", "last_name", "job_title", "email", "office_phone", "extension", "direct_phone", "mobile_phone", "city", "province_state", "country"];

function CampaignSetupWizard({ open, users, currentUser, onClose, onCreated }: { open: boolean; users: User[]; currentUser: User; onClose: () => void; onCreated: (result: CampaignImportResult) => void }) {
  const [step, setStep] = useState(0);
  const [details, setDetails] = useState<CampaignSetupDetails>(() => emptyCampaignDetails(currentUser.id));
  const [team, setTeam] = useState<CampaignSetupTeam>({ callerIds: [], localRepIds: [], productSmeIds: [] });
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [summary, setSummary] = useState<ImportSummary>(() => emptyImportSummary());
  const [fileName, setFileName] = useState("");
  const [fileSize, setFileSize] = useState(0);
  const [importId, setImportId] = useState("");
  const [fileError, setFileError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [previewPage, setPreviewPage] = useState(1);
  const validationVersion = useRef(0);
  const fileRef = useRef<HTMLInputElement>(null);

  function patchDetails<K extends keyof CampaignSetupDetails>(key: K, value: CampaignSetupDetails[K]) {
    setDetails((before) => ({ ...before, [key]: value }));
  }
  function toggleTeam(key: keyof CampaignSetupTeam, id: string) {
    setTeam((before) => ({ ...before, [key]: before[key].includes(id) ? before[key].filter((item) => item !== id) : [...before[key], id] }));
  }
  async function loadFile(file?: File) {
    if (!file) return;
    setFileError("");
    if (!file.name.toLowerCase().endsWith(".csv")) { setFileError("Choose a .csv file."); return; }
    if (file.size > MAX_IMPORT_FILE_BYTES) { setFileError(`This file is ${(file.size / 1024 / 1024).toFixed(1)} MB. CSV files may not exceed 20 MB.`); return; }
    try {
      const text = await readCsvFile(file, (loaded, total) => setProgress({ stage: "Uploading", current: loaded, total, message: `Reading ${formatBytes(loaded)} of ${formatBytes(total)}` }));
      const parsed = await parseCsvAsync(text, (current, total) => setProgress({ stage: "Parsing", current, total, message: `Parsed ${formatBytes(current)} of ${formatBytes(total)}` }));
      const analyzed = await analyzeImportRowsAsync(parsed, (current, total) => setProgress({ stage: "Validating", current, total, message: `Validated ${current.toLocaleString()} of ${total.toLocaleString()} rows` }));
      setRows(analyzed.rows); setSummary(analyzed.summary); setFileName(file.name); setFileSize(file.size); setPreviewPage(1);
      const recovery = readImportRecovery();
      if (recovery && recovery.fileName === file.name && recovery.fileSize === file.size) {
        setImportId(recovery.importId); setDetails(recovery.details); setTeam(recovery.team);
        setFileError("Interrupted import found. Continuing it will safely skip rows already saved.");
      } else setImportId(crypto.randomUUID());
    } catch (error) {
      setRows([]); setSummary(emptyImportSummary()); setFileName(""); setFileSize(0); setProgress(null);
      setFileError(error instanceof Error ? error.message : "The CSV could not be read.");
    }
  }
  function downloadTemplate() {
    const url = URL.createObjectURL(new Blob([csvTemplate()], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = "bd-campaign-contacts-template.csv"; link.click();
    URL.revokeObjectURL(url);
  }
  async function applyRowChange(next: ImportRow[]) {
    const version = ++validationVersion.current;
    setRows(next);
    const analyzed = await analyzeImportRowsAsync(next, (current, total) => setProgress({ stage: "Validating", current, total, message: `Revalidated ${current.toLocaleString()} of ${total.toLocaleString()} rows` }));
    if (version !== validationVersion.current) return;
    setRows(analyzed.rows); setSummary(analyzed.summary);
  }
  function updateCell(sourceRow: number, column: CsvColumn, value: string) {
    void applyRowChange(rows.map((row) => row.sourceRow === sourceRow ? { ...row, [column]: value } : row));
  }
  function toggleExcluded(sourceRow: number) {
    void applyRowChange(rows.map((row) => row.sourceRow === sourceRow ? { ...row, excluded: !row.excluded } : row));
  }
  const canContinue = step === 0 ? Boolean(details.name.trim() && details.ownerId)
    : step === 1 ? rows.length > 0
    : step === 2 ? summary.successfulRows > 0 && summary.uniqueAccounts > 0
    : true;
  async function continueStep() {
    if (step !== 1) { setStep((value) => value + 1); return; }
    setSaving(true); setFileError("");
    try {
      const matched = new Set<string>();
      for (let index = 0; index < rows.length; index += IMPORT_CHUNK_SIZE) {
        const response = await importRequest<{ matchedAccountKeys: string[] }>({ action: "check", rows: rows.slice(index, index + IMPORT_CHUNK_SIZE) });
        response.matchedAccountKeys.forEach((key) => matched.add(key));
        setProgress({ stage: "Checking contacts/accounts", current: Math.min(index + IMPORT_CHUNK_SIZE, rows.length), total: rows.length, message: `Checked ${Math.min(index + IMPORT_CHUNK_SIZE, rows.length).toLocaleString()} of ${rows.length.toLocaleString()} rows against existing accounts` });
      }
      setSummary((before) => ({ ...before, existingAccountsMatched: matched.size }));
      setStep(2);
    } catch (error) {
      setFileError(error instanceof Error ? error.message : "Existing accounts could not be checked.");
    } finally { setSaving(false); }
  }
  async function save(requestedStatus: "Draft" | "Pending Approval") {
    setSaving(true); setSaveError("");
    try {
      const activeImportId = importId || crypto.randomUUID();
      if (!importId) setImportId(activeImportId);
      writeImportRecovery({ importId: activeImportId, fileName, fileSize, details, team });
      setProgress({ stage: "Checking contacts/accounts", current: 0, total: rows.length, message: "Preparing resumable import" });
      await importRequest({ action: "start", importId: activeImportId, details, team, sourceFileName: fileName, sourceFileSize: fileSize, totalRows: rows.length, requestedStatus });
      setProgress({ stage: "Checking contacts/accounts", current: rows.length, total: rows.length, message: `${rows.length.toLocaleString()} rows ready in ${Math.ceil(rows.length / IMPORT_CHUNK_SIZE).toLocaleString()} database batches` });
      for (let index = 0; index < rows.length; index += IMPORT_CHUNK_SIZE) {
        const response = await importRequest<{ processedRows: number }>({ action: "chunk", importId: activeImportId, rows: rows.slice(index, index + IMPORT_CHUNK_SIZE) });
        setProgress({ stage: "Importing", current: response.processedRows, total: rows.length, message: `Imported or rejected ${response.processedRows.toLocaleString()} of ${rows.length.toLocaleString()} rows` });
      }
      setProgress({ stage: "Finalizing", current: 0, total: 1, message: "Calculating final account, contact, warning, and rejection totals" });
      const result = await importRequest<CampaignImportResult>({ action: "finalize", importId: activeImportId });
      setProgress({ stage: "Finalizing", current: 1, total: 1, message: `Campaign finalized with ${result.summary.successfulRows.toLocaleString()} successful rows` });
      localStorage.removeItem(IMPORT_RECOVERY_KEY);
      onCreated(result);
    } catch (error) {
      setSaveError(`${error instanceof Error ? error.message : "The campaign could not be saved."} Retry to resume from the last completed batch.`);
    } finally { setSaving(false); }
  }

  const pageCount = Math.max(1, Math.ceil(rows.length / PREVIEW_PAGE_SIZE));
  const visibleRows = rows.slice((previewPage - 1) * PREVIEW_PAGE_SIZE, previewPage * PREVIEW_PAGE_SIZE);

  return <Drawer open={open} wide title="New Campaign" eyebrow="Admin campaign setup" onClose={saving ? () => undefined : onClose} footer={
    <><Button variant="tertiary" disabled={saving} onClick={onClose}>{step === 0 ? "Cancel" : "Cancel Setup"}</Button>{step > 0 && <Button disabled={saving} onClick={() => setStep((value) => value - 1)}>Back</Button>}{step < 4 ? <Button variant="primary" disabled={!canContinue || saving} onClick={() => void continueStep()}>{saving && step === 1 ? "Checking..." : "Continue"}</Button> : <><Button disabled={saving} onClick={() => save("Draft")}>{saving ? "Saving..." : "Save as Draft"}</Button><Button variant="primary" disabled={saving} onClick={() => save("Pending Approval")}>{saving ? "Saving..." : "Submit for Approval"}</Button></>}</>
  }>
    <nav className="wizard-progress" aria-label="Campaign setup progress">{wizardSteps.map((label, index) => <button type="button" key={label} className={index === step ? "current" : index < step ? "complete" : ""} disabled={index > step} onClick={() => index < step && setStep(index)}><span>{index < step ? "✓" : index + 1}</span><b>{label}</b></button>)}</nav>
    {progress && <ImportProgressPanel progress={progress} />}
    {step === 0 && <CampaignDetailsStep details={details} users={users} patch={patchDetails} />}
    {step === 1 && <div className="wizard-section"><div><h3>Upload contact list</h3><p>Use the template so accounts and phone fields import cleanly.</p></div>
      <div className="upload-actions"><Button onClick={downloadTemplate}>Download CSV Template</Button><p>Each row is one contact. Repeat the account name for multiple contacts. Only account_name is required. Limit: 25,000 rows and 20 MB.</p></div>
      <div className={`csv-dropzone ${fileName ? "has-file" : ""}`} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); void loadFile(event.dataTransfer.files[0]); }}>
        <input ref={fileRef} className="sr-only" type="file" accept=".csv,text/csv" onChange={(event) => void loadFile(event.target.files?.[0])} />
        <span aria-hidden="true">CSV</span>{fileName ? <><h3>{fileName}</h3><p>{rows.length} data rows ready to review</p><div className="row-buttons"><Button compact onClick={() => fileRef.current?.click()}>Replace File</Button><Button compact variant="tertiary" onClick={() => { setRows([]); setFileName(""); if (fileRef.current) fileRef.current.value = ""; }}>Cancel</Button></div></> : <><h3>Drag and drop your CSV here</h3><p>or choose it from your computer</p><Button variant="primary" onClick={() => fileRef.current?.click()}>Browse Files</Button></>}
      </div>{fileError && <div className="message error-message" role="alert">{fileError}</div>}
    </div>}
    {step === 2 && <div className="wizard-section review-import"><div><h3>Review and fix data</h3><p>Warnings can be imported. Invalid rows are rejected while valid rows continue.</p></div>
      <ImportSummaryCards summary={summary} />
      {summary.failedRows > 0 && <div className="message error-message" role="alert"><strong>{summary.failedRows} invalid row(s) will be rejected.</strong> Valid rows will still import. You can fix, exclude, or download them. <Button compact onClick={() => downloadRejectedRows(rows, fileName)}>Download rejected rows</Button></div>}
      <div className="pagination-bar"><span>Showing rows {((previewPage - 1) * PREVIEW_PAGE_SIZE + 1).toLocaleString()}–{Math.min(previewPage * PREVIEW_PAGE_SIZE, rows.length).toLocaleString()} of {rows.length.toLocaleString()}</span><div><Button compact disabled={previewPage === 1} onClick={() => setPreviewPage((page) => page - 1)}>Previous</Button><span>Page {previewPage} of {pageCount}</span><Button compact disabled={previewPage === pageCount} onClick={() => setPreviewPage((page) => page + 1)}>Next</Button></div></div>
      <div className="preview-table-wrap"><table className="preview-table"><thead><tr><th>Include</th><th>Row</th>{previewColumns.map((column) => <th key={column}>{column.replaceAll("_", " ")}</th>)}<th>Issues</th></tr></thead><tbody>{visibleRows.map((row) => <tr key={row.sourceRow} className={row.excluded ? "excluded-row" : row.issues.some((issue) => issue.severity === "error") ? "error-row" : row.issues.length ? "warning-row" : ""}><td><input aria-label={`Include row ${row.sourceRow}`} type="checkbox" checked={!row.excluded} onChange={() => toggleExcluded(row.sourceRow)} /></td><td>{row.sourceRow}</td>{previewColumns.map((column) => { const issue = row.issues.find((item) => item.column === column); return <td key={column}>{issue ? <input aria-label={`${column} row ${row.sourceRow}`} className={`cell-${issue.severity}`} value={row[column]} onChange={(event) => updateCell(row.sourceRow, column, event.target.value)} /> : <span>{row[column] || "—"}{column === "account_name" && row.accountGroupSize > 1 && <small className="grouped-account">Grouped with {row.accountGroupSize.toLocaleString()} contacts</small>}</span>}</td>; })}<td><ul className="issue-list">{row.issues.map((issue, index) => <li className={issue.severity} key={`${issue.message}-${index}`}>{issue.message}</li>)}</ul></td></tr>)}</tbody></table></div>
    </div>}
    {step === 3 && <div className="wizard-section"><div><h3>Assign team</h3><p>Only people assigned as callers will see this campaign in calling and its leaderboard.</p></div>
      <div className="team-owner"><span>Campaign owner</span><strong>{userName(users, details.ownerId)}</strong></div>
      <div className="team-picker-grid"><TeamPicker title="Callers" help="Can access the campaign calling queue and leaderboard." users={users} selected={team.callerIds} onToggle={(id) => toggleTeam("callerIds", id)} /><TeamPicker title="Local sales representatives" help="May receive sales-qualified leads." users={users} selected={team.localRepIds} onToggle={(id) => toggleTeam("localRepIds", id)} /><TeamPicker title="Product SMEs / follow-up" help="Can participate in product and follow-up work." users={users} selected={team.productSmeIds} onToggle={(id) => toggleTeam("productSmeIds", id)} /></div>
    </div>}
    {step === 4 && <div className="wizard-section"><div><h3>Review and save</h3><p>Confirm the setup. The campaign cannot be started from this wizard.</p></div>
      <div className="final-review"><ReviewGroup title="Campaign details" rows={[["Name", details.name], ["Division", details.division], ["Objective", details.objective || "Not provided"], ["Product / service", details.productFocus || "Not provided"], ["Target customer", details.targetCustomer || "Not provided"], ["Owner", userName(users, details.ownerId)], ["Start date", details.startDate || "Not set"], ["End date", details.endDate || "None"]]} /><ReviewGroup title="Import" rows={importSummaryRows(summary)} /><ReviewGroup title="Team" rows={[["Assigned callers", String(team.callerIds.length)], ["Local sales reps", String(team.localRepIds.length)], ["SMEs / follow-up", String(team.productSmeIds.length)], ["Current status", "Draft"]]} /></div>
      {saveError && <div className="message error-message" role="alert">{saveError}</div>}
    </div>}
  </Drawer>;
}

function emptyCampaignDetails(ownerId: string): CampaignSetupDetails {
  return { name: "", description: "", division: "Mammoth", objective: "", productFocus: "", targetCustomer: "", startDate: "", endDate: "", ownerId, instructions: "" };
}
function CampaignDetailsStep({ details, users, patch }: { details: CampaignSetupDetails; users: User[]; patch: <K extends keyof CampaignSetupDetails>(key: K, value: CampaignSetupDetails[K]) => void }) {
  return <div className="wizard-section"><div><h3>Campaign details</h3><p>Start with the brief callers and approvers will use.</p></div><div className="form-grid">
    <label>Campaign name <span className="required-label">Required</span><input value={details.name} onChange={(event) => patch("name", event.target.value)} required /></label>
    <label>Company / division<select value={details.division} onChange={(event) => patch("division", event.target.value as CampaignSetupDetails["division"])}>{["Mammoth", "Lynx", "Stallion", "Other"].map((value) => <option key={value}>{value}</option>)}</select></label>
    <label className="span-2">Campaign description<textarea value={details.description} onChange={(event) => patch("description", event.target.value)} /></label>
    <label>Campaign objective<textarea value={details.objective} onChange={(event) => patch("objective", event.target.value)} /></label>
    <label>Product or service focus<textarea value={details.productFocus} onChange={(event) => patch("productFocus", event.target.value)} /></label>
    <label className="span-2">Target customer description<textarea value={details.targetCustomer} onChange={(event) => patch("targetCustomer", event.target.value)} /></label>
    <label>Start date<input type="date" value={details.startDate} onChange={(event) => patch("startDate", event.target.value)} /></label>
    <label>End date <span className="optional-label">Optional</span><input type="date" min={details.startDate || undefined} value={details.endDate} onChange={(event) => patch("endDate", event.target.value)} /></label>
    <label>Campaign owner<select value={details.ownerId} onChange={(event) => patch("ownerId", event.target.value)}>{users.map((user) => <option value={user.id} key={user.id}>{user.name}</option>)}</select></label>
    <label className="span-2">Campaign instructions / talking points<textarea value={details.instructions} onChange={(event) => patch("instructions", event.target.value)} placeholder="Add one talking point per line." /></label>
    <div className="locked-status span-2"><strong>Initial status: Draft</strong><p>New campaigns stay locked for callers until an admin approves and activates them.</p></div>
  </div></div>;
}
function ImportSummaryCards({ summary }: { summary: ImportSummary }) {
  return <div className="import-summary"><Metric label="Total rows" value={summary.totalRows} /><Metric label="Successful rows" value={summary.successfulRows} /><Metric label="Unique accounts" value={summary.uniqueAccounts} /><Metric label="Contacts found" value={summary.contactsFound} /><Metric label="Accounts consolidated" value={summary.accountsConsolidated} /><Metric label="Existing accounts matched" value={summary.existingAccountsMatched} /><Metric label="Possible duplicate contacts" value={summary.possibleDuplicateContacts} /><Metric label="Warnings" value={summary.warningRows} /><Metric label="Excluded rows" value={summary.excludedRows} /><Metric label="Rows that cannot be imported" value={summary.failedRows} /></div>;
}

const importStages: ImportStage[] = ["Uploading", "Parsing", "Validating", "Checking contacts/accounts", "Importing", "Finalizing"];
function ImportProgressPanel({ progress }: { progress: ImportProgress }) {
  const active = importStages.indexOf(progress.stage);
  const percent = progress.total ? Math.min(100, Math.round(progress.current / progress.total * 100)) : 0;
  return <section className="import-progress-panel" aria-live="polite"><ol>{importStages.map((stage, index) => <li key={stage} className={index < active ? "complete" : index === active ? "current" : "pending"}><span>{index < active ? "✓" : index + 1}</span><b>{stage}</b>{index === active && <small>{progress.message}</small>}</li>)}</ol><progress max={100} value={percent} /><strong>{percent}%</strong></section>;
}

function importSummaryRows(summary: ImportSummary): [string, string][] {
  return [
    ["Total rows", summary.totalRows.toLocaleString()], ["Successful rows", summary.successfulRows.toLocaleString()], ["Unique accounts", summary.uniqueAccounts.toLocaleString()],
    ["Contacts found", summary.contactsFound.toLocaleString()], ["Accounts consolidated", summary.accountsConsolidated.toLocaleString()],
    ["Existing accounts matched", summary.existingAccountsMatched.toLocaleString()], ["Possible duplicate contacts", summary.possibleDuplicateContacts.toLocaleString()],
    ["Warnings", summary.warningRows.toLocaleString()], ["Excluded rows", summary.excludedRows.toLocaleString()],
    ["Rows that cannot be imported", summary.failedRows.toLocaleString()],
  ];
}

const IMPORT_RECOVERY_KEY = "bd-campaign-active-import";
type ImportRecovery = { importId: string; fileName: string; fileSize: number; details: CampaignSetupDetails; team: CampaignSetupTeam };
function readImportRecovery(): ImportRecovery | null {
  try { return JSON.parse(localStorage.getItem(IMPORT_RECOVERY_KEY) || "null") as ImportRecovery | null; }
  catch { return null; }
}
function writeImportRecovery(recovery: ImportRecovery) { localStorage.setItem(IMPORT_RECOVERY_KEY, JSON.stringify(recovery)); }

async function importRequest<T = Record<string, unknown>>(payload: object): Promise<T> {
  const response = await fetch("/api/admin/campaigns/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
  const body = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(body.error || "The campaign import request failed.");
  return body;
}

function readCsvFile(file: File, onProgress: (loaded: number, total: number) => void) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onprogress = (event) => onProgress(event.loaded, event.total || file.size);
    reader.onerror = () => reject(new Error("The CSV could not be read."));
    reader.onload = () => resolve(String(reader.result || ""));
    reader.readAsText(file);
  });
}
function formatBytes(value: number) { return value >= 1024 * 1024 ? `${(value / 1024 / 1024).toFixed(1)} MB` : `${Math.round(value / 1024).toLocaleString()} KB`; }
function downloadRejectedRows(rows: ImportRow[], fileName: string) {
  const url = URL.createObjectURL(new Blob([rejectedRowsCsv(rows)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url; link.download = `${fileName.replace(/\.csv$/i, "") || "campaign-import"}-rejected.csv`; link.click(); URL.revokeObjectURL(url);
}
function TeamPicker({ title, help, users, selected, onToggle }: { title: string; help: string; users: User[]; selected: string[]; onToggle: (id: string) => void }) {
  return <fieldset className="team-picker"><legend>{title}</legend><p>{help}</p>{users.map((user) => <label className="check-row" key={user.id}><input type="checkbox" checked={selected.includes(user.id)} onChange={() => onToggle(user.id)} /><span><strong>{user.name}</strong><small>{user.role}</small></span></label>)}</fieldset>;
}
function ReviewGroup({ title, rows }: { title: string; rows: [string, string][] }) {
  return <section><h4>{title}</h4><dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>;
}

export function Overview({ campaign, accounts, contacts, users, participants, tasks, callbacks, sqls, contactStates, campaignUpdates, currentUser, notice, onBack, onStart, onOpenGrid, onSaveCampaign }: { campaign: Campaign; accounts: Account[]; contacts: Contact[]; users: User[]; participants: CampaignParticipant[]; tasks: FollowUpTask[]; callbacks: ScheduledCallback[]; sqls: SalesQualifiedLead[]; contactStates: CampaignContactState[]; campaignUpdates: CampaignUpdate[]; currentUser: User; notice: string; onBack: () => void; onStart: () => void; onOpenGrid: (preset?: string) => void; onSaveCampaign: (draft: CampaignEditDraft) => Promise<void> }) {
  const [briefTab, setBriefTab] = useState("Objective");
  const [editing, setEditing] = useState(false);
  const campaignContacts = contacts.filter((item) => inCampaign(campaign, item));
  const readiness = campaignReadiness(campaign, participants, contacts);
  const statusCount = (status: CallStatus) => campaignContacts.filter((item) => effectiveCallStatus(contactStates.find((state) => state.campaignId === campaign.id && state.contactId === item.id), callbacks.find((callback) => callback.contactId === item.id), NOW) === status).length;
  const brief: Record<string, string | string[]> = { Objective: campaign.goal, "Talk Track": campaign.script, "Key Questions": campaign.keyQuestions, Qualification: campaign.qualificationCriteria, "SQL Handoff": campaign.handoffInstructions };
  const metricGroups = [
    { title: "Campaign size", items: [["Accounts", campaign.accountCount ?? campaign.accountIds.length, "All Campaign Contacts"], ["Contacts", campaign.contactCount ?? campaignContacts.length, "All Campaign Contacts"], ["Not Started", statusCount("Not Started"), "Not Started"]] },
    { title: "Calling results", items: [["Connected", statusCount("Connected"), "Connected"], ["Not Connected", statusCount("Not Connected"), "Not Connected"], ["Voicemail", statusCount("Voicemail"), "Voicemail"], ["Invalid", statusCount("Invalid"), "Invalid"]] },
    { title: "Follow-up", items: [["Callbacks", statusCount("Callback"), "Callbacks Required"], ["SQLs", sqls.filter((item) => item.campaignId === campaign.id).length, "SQLs Generated"], ["Open Tasks", tasks.filter((item) => item.campaignId === campaign.id && !["Completed", "Cancelled"].includes(item.status)).length, "All Campaign Contacts"]] },
  ] as { title: string; items: [string, number, string][] }[];
  return <div className="screen"><CampaignContextHeader campaign={campaign} users={users} readinessReady={readiness.ready} onBack={onBack} action={<><Button onClick={() => onOpenGrid("All Campaign Contacts")}>View Accounts & Contacts</Button>{currentUser.role === "System Admin" && <Button onClick={() => setEditing(true)}>Edit campaign</Button>}{readiness.ready && <Button variant="primary" onClick={onStart}>Enter calling workflow</Button>}</>} />
    {notice && <div className="message success-message" role="status">{notice}</div>}
    {!readiness.ready && <div className="readiness-message" role="status"><strong>Campaign locked</strong><ul>{readiness.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul></div>}
    {editing && <CampaignEditDrawer campaign={campaign} participants={participants} users={users} onClose={() => setEditing(false)} onSave={onSaveCampaign} />}
    <section className="panel campaign-brief"><div className="section-heading"><div><p className="eyebrow">Campaign Brief</p><h3>What callers need to know</h3></div></div><Tabs values={Object.keys(brief)} value={briefTab} setValue={setBriefTab} label="Campaign brief sections" /><div className="brief-content" role="tabpanel"><h4>{briefTab}</h4>{Array.isArray(brief[briefTab]) ? <ul>{(brief[briefTab] as string[]).map((item) => <li key={item}>{item}</li>)}</ul> : <p>{brief[briefTab]}</p>}</div></section>
    <div className="metric-groups">{metricGroups.map((group) => <section className="metric-group" key={group.title}><h3>{group.title}</h3><div>{group.items.map(([label, value, preset]) => <button type="button" className="summary-card" key={label} onClick={() => onOpenGrid(preset)}><span>{label}</span><strong>{value}</strong><small>View contacts →</small></button>)}</div></section>)}</div>
    <div className="overview-secondary"><section className="panel"><div className="section-heading"><div><h3>Campaign team</h3><p>Campaign participation is managed through campaign editing.</p></div></div><p><strong>Owner:</strong> {userName(users, campaign.ownerId)}</p><div className="read-only-team">{participants.filter((item) => item.campaignId === campaign.id && item.active && item.participationType !== "Owner").map((item) => <div key={item.id}><strong>{userName(users, item.userId)}</strong><span>{item.participationType}</span></div>)}</div></section>
      <section className="panel"><h3>Product SME</h3>{campaign.productSme ? <><p><strong>{campaign.productSme.name}</strong><br />{campaign.productSme.title}</p><p>{campaign.productSme.availability}<br />Preferred: {campaign.productSme.preferredContactMethod}</p><div className="row-buttons"><a className="button secondary" href={`mailto:${campaign.productSme.email}`}>Email SME</a><a className="button secondary" href={createTelLink(campaign.productSme.phone)}>Call SME</a></div></> : <p className="muted">No Product SME configured.</p>}</section>
      <section className="panel"><h3>Pinned updates</h3><UpdateList updates={campaignUpdates.filter((item) => item.pinned)} users={users} /></section>
      <section className="panel"><h3>Recent activity</h3><div className="history-list">{sqls.filter((item) => item.campaignId === campaign.id).slice(0, 3).map((item) => <article key={item.id}><strong>SQL · {contactLabel(contacts, item.contactId)}</strong><span>Assigned to {userName(users, item.assignedUserId)}</span></article>)}{tasks.filter((item) => item.campaignId === campaign.id).slice(0, 3).map((item) => <article key={item.id}><strong>Task · {item.title}</strong><span>{item.status} · {accountName(accounts, item.accountId)}</span></article>)}</div></section>
    </div>
  </div>;
}

function CampaignEditDrawer({ campaign, participants, users, onClose, onSave }: { campaign: Campaign; participants: CampaignParticipant[]; users: User[]; onClose: () => void; onSave: (draft: CampaignEditDraft) => Promise<void> }) {
  const [draft, setDraft] = useState<CampaignEditDraft>(() => campaignEditDraft(campaign, participants));
  const [initialSnapshot, setInitialSnapshot] = useState(() => JSON.stringify(campaignEditDraft(campaign, participants)));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dirty = JSON.stringify(draft) !== initialSnapshot;
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const patch = <K extends keyof CampaignEditDraft>(key: K, value: CampaignEditDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const patchProductSme = <K extends keyof CampaignEditDraft["productSme"]>(key: K, value: CampaignEditDraft["productSme"][K]) =>
    setDraft((current) => ({ ...current, productSme: { ...current.productSme, [key]: value } }));
  const toggle = (key: "callerIds" | "followUpAssigneeIds" | "localSalesRepresentativeIds" | "productSmeParticipantIds", id: string) =>
    setDraft((current) => ({ ...current, [key]: current[key].includes(id) ? current[key].filter((item) => item !== id) : [...current[key], id] }));
  const requestClose = () => { if (!dirty || window.confirm("Discard unsaved campaign changes?")) onClose(); };
  const save = async () => {
    const validationError = validateCampaignEdit(draft, users);
    if (validationError) { setError(validationError); return; }
    setSaving(true); setError("");
    try { await onSave(draft); setInitialSnapshot(JSON.stringify(draft)); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Campaign changes could not be saved."); }
    finally { setSaving(false); }
  };
  return <Drawer open wide title="Edit campaign" eyebrow="System Admin" onClose={saving ? () => undefined : requestClose} footer={<><Button variant="tertiary" disabled={saving} onClick={requestClose}>Cancel</Button><Button variant="primary" disabled={saving || !dirty} onClick={() => void save()}>{saving ? "Saving..." : "Save changes"}</Button></>}>
    <div className="wizard-section campaign-edit-form">
      <div><h3>Campaign details</h3><p>Update the existing campaign record. Accounts, contacts, calls, SQLs, tasks, notes, updates, and reporting are preserved.</p></div>
      <div className="form-grid">
        <label>Campaign name <span className="required-label">Required</span><input value={draft.name} onChange={(event) => patch("name", event.target.value)} required /></label>
        <label>Campaign status <span className="required-label">Required</span><select value={draft.status} onChange={(event) => patch("status", event.target.value as CampaignEditDraft["status"])}>{campaignStatusOptions.map((status) => <option value={status} key={status}>{status}</option>)}</select></label>
        <label>Company / division<select value={draft.division} onChange={(event) => patch("division", event.target.value as CampaignEditDraft["division"])}>{["Mammoth", "Lynx", "Stallion", "Other"].map((value) => <option value={value} key={value}>{value}</option>)}</select></label>
        <label>Campaign owner <span className="required-label">Required</span><select value={draft.ownerId} onChange={(event) => patch("ownerId", event.target.value)}>{users.map((user) => <option value={user.id} key={user.id}>{user.name}</option>)}</select></label>
        <label className="span-2">Description<textarea value={draft.description} onChange={(event) => patch("description", event.target.value)} /></label>
        <label>Objective<textarea value={draft.objective} onChange={(event) => patch("objective", event.target.value)} /></label>
        <label>Product or service focus<textarea value={draft.productFocus} onChange={(event) => patch("productFocus", event.target.value)} /></label>
        <label>Market or target audience <span className="required-label">Required</span><textarea value={draft.targetMarket} onChange={(event) => patch("targetMarket", event.target.value)} required /></label>
        <label>Target customer description<textarea value={draft.targetCustomer} onChange={(event) => patch("targetCustomer", event.target.value)} /></label>
        <label>Start date<input type="date" value={draft.startDate} onChange={(event) => patch("startDate", event.target.value)} /></label>
        <label>End date <span className="optional-label">Optional</span><input type="date" min={draft.startDate || undefined} value={draft.endDate} onChange={(event) => patch("endDate", event.target.value)} /></label>
        <label className="span-2">Campaign instructions / talking points<textarea value={draft.instructions} onChange={(event) => patch("instructions", event.target.value)} placeholder="Add one talking point per line." /></label>
        <label className="span-2">Launch notes<textarea value={draft.launchNotes} onChange={(event) => patch("launchNotes", event.target.value)} /></label>
      </div>
      <div><h3>Assigned team</h3><p>Readiness updates immediately after these assignments are saved.</p></div>
      <div className="team-picker-grid campaign-edit-team">
        <TeamPicker title="Assigned callers" help="Can enter the calling workflow." users={users} selected={draft.callerIds} onToggle={(id) => toggle("callerIds", id)} />
        <TeamPicker title="Follow-up assignees" help="Can receive campaign follow-up work." users={users} selected={draft.followUpAssigneeIds} onToggle={(id) => toggle("followUpAssigneeIds", id)} />
        <TeamPicker title="Local sales representatives" help="May receive qualified opportunities." users={users} selected={draft.localSalesRepresentativeIds} onToggle={(id) => toggle("localSalesRepresentativeIds", id)} />
        <TeamPicker title="Product SME participants" help="People assigned to product support." users={users} selected={draft.productSmeParticipantIds} onToggle={(id) => toggle("productSmeParticipantIds", id)} />
      </div>
      <div><h3>Product SME information</h3><p>Keep the campaign’s product support contact details current.</p></div>
      <div className="form-grid">
        <label>Name<input value={draft.productSme.name} onChange={(event) => patchProductSme("name", event.target.value)} /></label>
        <label>Title / expertise<input value={draft.productSme.title} onChange={(event) => patchProductSme("title", event.target.value)} /></label>
        <label>Email<input type="email" value={draft.productSme.email} onChange={(event) => patchProductSme("email", event.target.value)} /></label>
        <label>Phone<input value={draft.productSme.phone} onChange={(event) => patchProductSme("phone", event.target.value)} /></label>
        <label>Availability<input value={draft.productSme.availability} onChange={(event) => patchProductSme("availability", event.target.value)} /></label>
        <label>Preferred contact method<select value={draft.productSme.preferredContactMethod} onChange={(event) => patchProductSme("preferredContactMethod", event.target.value as CampaignEditDraft["productSme"]["preferredContactMethod"])}>{productSmeContactMethods.map((method) => <option value={method} key={method}>{method}</option>)}</select></label>
        <label className="span-2">SME notes<textarea value={draft.productSme.notes} onChange={(event) => patchProductSme("notes", event.target.value)} /></label>
      </div>
      {error && <div className="message error-message" role="alert">{error}</div>}
    </div>
  </Drawer>;
}
function UpdateList({ updates, users }: { updates: CampaignUpdate[]; users: User[] }) { return <div className="history-list">{updates.length ? updates.map((item) => <article key={item.id}><strong>{item.title}</strong><span>{item.category} · {userName(users, item.authorUserId)}</span><p>{item.message}</p></article>) : <p className="muted">No pinned updates.</p>}</div>; }

type GridProps = { campaign: Campaign; accounts: Account[]; contacts: Contact[]; users: User[]; currentUser: User; participants: CampaignParticipant[]; assignments: RecordAssignment[]; contactStates: CampaignContactState[]; callbacks: ScheduledCallback[]; sqls: SalesQualifiedLead[]; auditEvents: AuditEvent[]; initialView: string; onBack: () => void; onBulkAssign: (ids: string[], callerId?: string) => { accountsUpdated: number; contactsUpdated: number; errors: number; skipped: number }; onOpenCalling: (id: string) => void; onStatusChange: (id: string, status: CallStatus) => void; onCallbackChange: (id: string, required: boolean) => void };

export function CampaignContactsGrid(props: GridProps) {
  const { campaign, accounts, contacts, users, currentUser, participants, assignments, contactStates, callbacks, sqls, auditEvents } = props;
  const manager = canManageAccountAssignments(currentUser, campaign);
  const campaignAccounts = accounts.filter((item) => campaign.accountIds.includes(item.id));
  const campaignContacts = contacts.filter((item) => inCampaign(campaign, item));
  const [quickView, setQuickView] = useState(props.initialView || (manager ? "All Campaign Contacts" : "My Calling List"));
  const [search, setSearch] = useState(""); const [accountFilter, setAccountFilter] = useState("All"); const [callerFilter, setCallerFilter] = useState("All"); const [statusFilter, setStatusFilter] = useState("All");
  const [callbackFilter, setCallbackFilter] = useState("All"); const [sqlFilter, setSqlFilter] = useState("All"); const [sort, setSort] = useState("Account"); const [grouped, setGrouped] = useState(true); const [page, setPage] = useState(1); const [advancedOpen, setAdvancedOpen] = useState(false);
  const [detailId, setDetailId] = useState(""); const [saveState, setSaveState] = useState<"Saved" | "Saving" | "Error saving">("Saved");
  const [assignmentOpen, setAssignmentOpen] = useState(false); const [selectedAccounts, setSelectedAccounts] = useState<Set<string>>(new Set()); const [selectedCaller, setSelectedCaller] = useState(""); const [accountSearch, setAccountSearch] = useState(""); const [assignmentFilter, setAssignmentFilter] = useState("All"); const [assignmentResult, setAssignmentResult] = useState(""); const [confirmAssignment, setConfirmAssignment] = useState<"assign" | "clear" | null>(null);
  useEffect(() => {
    // Pagination is derived from the filter set; returning to page one avoids empty result pages.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPage(1);
  }, [search, accountFilter, callerFilter, statusFilter, callbackFilter, sqlFilter, sort, grouped, quickView]);
  const stateFor = (id: string) => contactStates.find((item) => item.campaignId === campaign.id && item.contactId === id);
  const callbackFor = (id: string) => callbacks.find((item) => item.contactId === id && ["Scheduled", "Available to Call"].includes(item.status));
  const statusFor = (id: string) => effectiveCallStatus(stateFor(id), callbackFor(id), NOW);
  const assigneeFor = (contact: Contact) => inheritedCallerId(contact, campaign.id, assignments);
  const sqlFor = (id: string) => sqlStatusForContact(sqls.filter((item) => item.campaignId === campaign.id), id);
  const sqlNotesFor = (id: string) => sqls.filter((item) => item.campaignId === campaign.id && item.contactId === id).map((item) => item.additionalNotes || item.opportunityNeed || "").filter(Boolean).join("\n");
  let filtered = campaignContacts.filter((contact) => { const text = `${accountName(accounts, contact.accountId)} ${contactName(contact)} ${contact.title}`.toLowerCase(); const assignee = assigneeFor(contact); const status = statusFor(contact.id); const contactSql = sqlFor(contact.id); return text.includes(search.toLowerCase()) && (accountFilter === "All" || contact.accountId === accountFilter) && (callerFilter === "All" || assignee === callerFilter) && (statusFilter === "All" || status === statusFilter) && (callbackFilter === "All" || (callbackFilter === "Yes") === Boolean(callbackFor(contact.id))) && (sqlFilter === "All" || (sqlFilter === "No SQL" ? contactSql.count === 0 : contactSql.count > 0)) && (quickView === "All Campaign Contacts" || quickView === "My Calling List" && assignee === currentUser.id || quickView === "Unassigned Accounts" && !assignee || quickView === "Callbacks Required" && Boolean(callbackFor(contact.id)) || quickView === "SQLs Generated" && contactSql.count > 0 || callStatuses.includes(quickView as CallStatus) && status === quickView); });
  filtered = [...filtered].sort((a, b) => sort === "Contact" ? contactName(a).localeCompare(contactName(b)) : sort === "Call Status" ? statusFor(a.id).localeCompare(statusFor(b.id)) : accountName(accounts, a.accountId).localeCompare(accountName(accounts, b.accountId)) || contactName(a).localeCompare(contactName(b)));
  const pageSize = 25; const pages = Math.max(1, Math.ceil(filtered.length / pageSize)); const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const detail = byId(contacts, detailId); const detailSqls = sqls.filter((item) => item.contactId === detailId); const detailAudit = auditEvents.filter((item) => item.contactId === detailId).slice(0, 8);
  const assignmentAccounts = campaignAccounts.filter((item) => item.name.toLowerCase().includes(accountSearch.toLowerCase()) && (assignmentFilter === "All" || (assignmentFilter === "Unassigned" ? !accountAssigneeId(assignments, campaign.id, item.id) : accountAssigneeId(assignments, campaign.id, item.id) === assignmentFilter)));
  const activeFilters = [["Account", accountFilter], ["Caller", callerFilter], ["Status", statusFilter], ["Callback", callbackFilter], ["SQL", sqlFilter]].filter(([, value]) => value !== "All");
  function clearFilters() { setSearch(""); setAccountFilter("All"); setCallerFilter("All"); setStatusFilter("All"); setCallbackFilter("All"); setSqlFilter("All"); setSort("Account"); setGrouped(true); }
  function save(action: () => void) { try { setSaveState("Saving"); action(); window.setTimeout(() => setSaveState("Saved"), 250); } catch { setSaveState("Error saving"); } }
  function applyAssignment(clear: boolean) { const ids = [...selectedAccounts]; if (!ids.length || (!clear && !selectedCaller)) return; const result = props.onBulkAssign(ids, clear ? undefined : selectedCaller); setAssignmentResult(`${result.accountsUpdated} Accounts updated · ${result.contactsUpdated} Contacts updated · ${result.errors} errors · ${result.skipped} skipped`); setSelectedAccounts(new Set()); setConfirmAssignment(null); }
  return <div className="screen campaign-contacts-screen"><CampaignContextHeader campaign={campaign} users={users} backLabel="Campaign overview" onBack={props.onBack} action={<><span className={`save-state save-${saveState.toLowerCase().replace(" ", "-")}`} role="status">{saveState}</span>{manager && <Button variant="primary" onClick={() => setAssignmentOpen(true)}>Assign Accounts</Button>}</>} />
    <Tabs values={["My Calling List", "All Campaign Contacts", "Unassigned Accounts", "Callbacks Required", "SQLs Generated"]} value={quickView} setValue={setQuickView} label="Contact quick views" />
    <section className="filter-stack"><div className="primary-filters"><label className="search-field">Search contacts<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Account, contact or job title" /></label><SelectField label="Account" value={accountFilter} set={setAccountFilter} options={campaignAccounts.map((item) => [item.id, item.name])} /><SelectField label="Assigned caller" value={callerFilter} set={setCallerFilter} options={users.map((item) => [item.id, item.name])} /><SelectField label="Call status" value={statusFilter} set={setStatusFilter} options={callStatuses.map((item) => [item, item])} /><Button variant="tertiary" onClick={() => setAdvancedOpen((open) => !open)} aria-expanded={advancedOpen}>Advanced filters {advancedOpen ? "−" : "+"}</Button></div>{advancedOpen && <div className="advanced-filters"><SelectField label="Callback required" value={callbackFilter} set={setCallbackFilter} options={[["Yes", "Yes"], ["No", "No"]]} /><SelectField label="SQL status" value={sqlFilter} set={setSqlFilter} options={[["Has SQL", "Has SQL"], ["No SQL", "No SQL"]]} /><label>Sort<select value={sort} onChange={(event) => setSort(event.target.value)}><option>Account</option><option>Contact</option><option>Call Status</option></select></label><label className="check-row"><input type="checkbox" checked={grouped} onChange={(event) => setGrouped(event.target.checked)} />Group by Account</label></div>}<div className="filter-summary"><div>{activeFilters.map(([label, value]) => <span className="filter-chip" key={label}>{label}: {label === "Account" ? accountName(accounts, value) : label === "Caller" ? userName(users, value) : value}</span>)}{!activeFilters.length && !search && <span>No filters applied</span>}</div><Button variant="tertiary" compact onClick={clearFilters}>Clear All Filters</Button></div></section>
    <div className="campaign-grid-meta"><span>{filtered.length} contacts · {campaignAccounts.length} accounts</span><span>Page {page} of {pages}</span></div>
    <div className="campaign-grid-wrap"><table className="campaign-contact-grid"><thead><tr><th>Account</th><th>Contact</th><th>Job Title</th><th>Assigned Caller</th><th>Callback Required</th><th>Call Status</th><th>SQL Status</th>{quickView === "SQLs Generated" && <th>SQL Notes</th>}</tr></thead><tbody>{visible.map((item, index) => { const assigned = assigneeFor(item); const status = statusFor(item.id); const contactSql = sqlFor(item.id); const editable = canEditCallingFields(currentUser, campaign, item, assignments, participants); const showGroup = grouped && (index === 0 || visible[index - 1].accountId !== item.accountId); return <FragmentRows key={item.id} group={showGroup ? accountName(accounts, item.accountId) : undefined} columns={quickView === "SQLs Generated" ? 8 : 7}><tr onDoubleClick={() => setDetailId(item.id)}><td>{accountName(accounts, item.accountId)}</td><td><button type="button" className="contact-link" onClick={() => setDetailId(item.id)}>{contactName(item)}</button><span className="cell-subtext">{item.email}</span></td><td>{item.title}</td><td>{manager ? <button type="button" className="assignment-link" onClick={() => { setAssignmentOpen(true); setSelectedAccounts(new Set([item.accountId])); }}>{userName(users, assigned)}</button> : userName(users, assigned)}</td><td><select aria-label={`Callback Required for ${contactName(item)}`} value={callbackFor(item.id) ? "Yes" : "No"} disabled={!editable} onChange={(event) => save(() => props.onCallbackChange(item.id, event.target.value === "Yes"))}><option>Yes</option><option>No</option></select></td><td><select aria-label={`Call Status for ${contactName(item)}`} value={status} disabled={!editable || status === "Callback"} onChange={(event) => save(() => props.onStatusChange(item.id, event.target.value as CallStatus))}>{callStatuses.map((value) => <option key={value}>{value}</option>)}</select></td><td><div className="table-actions"><button type="button" className="sql-status-link" onClick={() => setDetailId(item.id)}>{contactSql.label}{contactSql.count > 1 ? ` (${contactSql.count})` : ""}</button>{editable && <Button variant="primary" compact onClick={() => props.onOpenCalling(item.id)}>Call / Open</Button>}</div></td>{quickView === "SQLs Generated" && <td className="sql-notes-cell">{sqlNotesFor(item.id)}</td>}</tr></FragmentRows>; })}</tbody></table></div>
    {!visible.length && <EmptyState title="No contacts match" copy="Try another quick view or clear the active filters." />}
    <div className="pagination"><Button compact disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</Button><span>Page {page} of {pages}</span><Button compact disabled={page >= pages} onClick={() => setPage((value) => value + 1)}>Next</Button></div>
    <Drawer open={Boolean(detail)} title={detail ? contactName(detail) : "Contact details"} eyebrow="Contact detail" onClose={() => setDetailId("")} footer={detail && <Button variant="primary" disabled={!canEditCallingFields(currentUser, campaign, detail, assignments, participants)} onClick={() => props.onOpenCalling(detail.id)}>Open in Calling</Button>}>{detail && <div className="drawer-sections"><section><h3>Contact and account</h3><p><strong>{accountName(accounts, detail.accountId)}</strong><br />{detail.title}<br /><a href={`mailto:${detail.email}`}>{detail.email}</a></p>{phoneOptions(detail).map((phone) => <p key={phone.type}><strong>{phone.type}:</strong> {phone.number}{phone.extension ? ` ext. ${phone.extension}` : ""}</p>)}</section><section><h3>Assignment and status</h3><dl className="details-list"><div><dt>Assigned caller</dt><dd>{userName(users, assigneeFor(detail))}</dd></div><div><dt>Call status</dt><dd>{statusFor(detail.id)}</dd></div><div><dt>Callback</dt><dd>{callbackFor(detail.id) ? effectiveCallbackStatus(callbackFor(detail.id), NOW) : "None"}</dd></div></dl></section><section><h3>Related SQLs</h3>{detailSqls.length ? detailSqls.map((item) => <article className="mini-card" key={item.id}><strong>{item.status ?? "Submitted"} · {item.rank}</strong><p>{item.additionalNotes || item.opportunityNeed}</p>{item.requiredTaskId && <span>Follow-up task: {item.requiredTaskId}</span>}</article>) : <p className="muted">No SQLs for this contact.</p>}</section><section><h3>Audit history</h3>{detailAudit.length ? detailAudit.map((event) => <article className="mini-card" key={event.id}><strong>{event.fieldChanged}: {event.previousValue} → {event.newValue}</strong><p>{event.source} · {userName(users, event.userId)}</p><span>{new Date(event.timestamp).toLocaleString()}</span></article>) : <p className="muted">No changes recorded.</p>}</section></div>}</Drawer>
    <Drawer open={assignmentOpen && manager} title="Assign Accounts" eyebrow="Mass assignment" wide onClose={() => { setAssignmentOpen(false); setConfirmAssignment(null); }} footer={<><Button onClick={() => setAssignmentOpen(false)}>Cancel</Button><Button variant="danger" disabled={!selectedAccounts.size} onClick={() => setConfirmAssignment("clear")}>Clear Assignment</Button><Button variant="primary" disabled={!selectedCaller || !selectedAccounts.size} onClick={() => setConfirmAssignment("assign")}>Assign / Reassign</Button></>}><p className="drawer-intro">Select accounts once. Every contact in those accounts inherits the same caller assignment.</p><div className="filter-bar"><label className="search-field">Search accounts<input value={accountSearch} onChange={(event) => setAccountSearch(event.target.value)} /></label><SelectField label="Existing caller" value={assignmentFilter} set={setAssignmentFilter} options={[["Unassigned", "Unassigned"], ...users.map((item) => [item.id, item.name] as [string, string])]} /><label>New caller<select value={selectedCaller} onChange={(event) => setSelectedCaller(event.target.value)}><option value="">Choose caller</option>{users.filter((item) => participants.some((part) => part.campaignId === campaign.id && part.userId === item.id && part.participationType === "Caller" && part.active)).map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label></div><div className="assignment-toolbar"><Button compact onClick={() => setSelectedAccounts(new Set(assignmentAccounts.map((item) => item.id)))}>Select all filtered Accounts</Button><span>{selectedAccounts.size} accounts selected · {campaignContacts.filter((item) => selectedAccounts.has(item.accountId)).length} affected contacts</span></div><div className="assignment-table-wrap"><table><thead><tr><th>Choose</th><th>Account</th><th>Contacts</th><th>Existing caller</th></tr></thead><tbody>{assignmentAccounts.map((item) => <tr key={item.id}><td><input aria-label={`Select ${item.name}`} type="checkbox" checked={selectedAccounts.has(item.id)} onChange={(event) => setSelectedAccounts((current) => { const next = new Set(current); event.target.checked ? next.add(item.id) : next.delete(item.id); return next; })} /></td><td>{item.name}</td><td>{campaignContacts.filter((contact) => contact.accountId === item.id).length}</td><td>{userName(users, accountAssigneeId(assignments, campaign.id, item.id))}</td></tr>)}</tbody></table></div>{assignmentResult && <div className="assignment-result" role="status">{assignmentResult}</div>}{confirmAssignment && <div className={`confirm-action ${confirmAssignment === "clear" ? "danger-confirm" : ""}`}><strong>{confirmAssignment === "clear" ? "Clear these assignments?" : `Assign to ${userName(users, selectedCaller)}?`}</strong><p>{selectedAccounts.size} accounts and {campaignContacts.filter((item) => selectedAccounts.has(item.accountId)).length} contacts will be updated.</p><div className="row-buttons"><Button onClick={() => setConfirmAssignment(null)}>Go back</Button><Button variant={confirmAssignment === "clear" ? "danger" : "primary"} onClick={() => applyAssignment(confirmAssignment === "clear")}>Confirm {confirmAssignment === "clear" ? "clear" : "assignment"}</Button></div></div>}</Drawer>
  </div>;
}

function FragmentRows({ group, children, columns = 7 }: { group?: string; children: React.ReactNode; columns?: number }) { return <>{group && <tr className="account-group-row"><td colSpan={columns}>{group}</td></tr>}{children}</>; }

type CallingProps = { account: Account; accountIndex: number; accountTotal: number; assignments: RecordAssignment[]; callbacks: ScheduledCallback[]; campaign: Campaign; contact: Contact; contacts: (Contact & { campaignCallStatus?: CallStatus })[]; currentCallback?: ScheduledCallback; isolatedMode: boolean; logs: CallLog[]; note: string; onLog: (result: CallResult) => void; onMove: (amount: number) => void; onNext: () => void; onSelect: (id: string) => void; onSimulate: () => void; openSql: () => void; phoneType: PhoneType; phones: { type: PhoneType; number: string; extension?: string }[]; queueNotice: string; selectedPhone?: { type: PhoneType; number: string; extension?: string }; setNote: (value: string) => void; setPhoneType: (value: PhoneType) => void; showCallback: boolean; setShowCallback: (value: boolean) => void; callbackDate: string; callbackTime: string; callbackReason: string; setCallbackDate: (value: string) => void; setCallbackTime: (value: string) => void; setCallbackReason: (value: string) => void; scheduleCallback: () => void; showSql: boolean; setShowSql: (value: boolean) => void; sqlRank: SqlRank; setSqlRank: (value: SqlRank) => void; sqlNotes: string; setSqlNotes: (value: string) => void; submitSql: () => void; simulationNotice: string; users: User[] };

export function Calling(p: CallingProps) {
  const history = p.logs.filter((log) => log.contactId === p.contact.id);
  const [guideTab, setGuideTab] = useState("Talk Track");
  const guide: Record<string, string[]> = { "Talk Track": p.campaign.script, Questions: p.campaign.keyQuestions, Qualification: p.campaign.qualificationCriteria, "SQL Handoff": p.campaign.handoffInstructions };
  return <div className="screen calling-screen"><CampaignContextHeader campaign={p.campaign} users={p.users} action={<Button variant="primary" className="next-contact-button" onClick={p.onNext}>Next Contact →</Button>} />
    <div className="calling-workspace"><aside className="queue-panel"><div className="queue-account"><p className="eyebrow">Account {p.accountIndex + 1} of {p.accountTotal}</p><h3>{p.account.name}</h3><div className="badge-stack"><StatusBadge text={p.account.status} /><span>{p.account.industry}</span></div><p><strong>Assigned:</strong> {userName(p.users, accountAssigneeId(p.assignments, p.campaign.id, p.account.id))}</p><div className="account-nav"><Button compact disabled={!p.accountIndex} onClick={() => p.onMove(-1)}>← Previous Account</Button><Button compact disabled={p.accountIndex === p.accountTotal - 1} onClick={() => p.onMove(1)}>Next Account →</Button></div></div><div className="queue-heading"><p className="eyebrow">Contact queue</p><strong>{p.contacts.length} available</strong></div><div className="contact-picker expanded-contact-picker">{p.contacts.map((item) => { const callback = p.callbacks.find((candidate) => candidate.contactId === item.id && ["Scheduled", "Available to Call"].includes(candidate.status)); return <button type="button" className={item.id === p.contact.id ? "selected" : ""} key={item.id} onClick={() => p.onSelect(item.id)}><span><strong>{contactName(item)}</strong><small>{item.title}</small><small>{userName(p.users, accountAssigneeId(p.assignments, p.campaign.id, item.accountId))}</small></span><span className="contact-state"><StatusBadge text={item.campaignCallStatus ?? "Not Started"} />{callback && <i className="callback-badge">Callback</i>}</span></button>; })}</div></aside>
      <section className="call-main-panel"><div className="call-header"><div><p className="eyebrow">Selected contact</p><h2>{contactName(p.contact)}</h2><p>{p.contact.title} · {p.account.name}</p><a href={`mailto:${p.contact.email}`}>{p.contact.email}</a></div><StatusBadge text={p.contacts.find((item) => item.id === p.contact.id)?.campaignCallStatus ?? "Not Started"} /></div>
        {p.queueNotice && <div className="readiness-message" role="status"><strong>Calling queue</strong><p>{p.queueNotice}</p></div>}
        {(p.contact.doNotCall || p.contact.emailOptOut) && <div className="danger-message" role="alert"><strong>Contact restriction</strong><p>{p.contact.doNotCall ? "This contact is marked Do Not Call." : "This contact has opted out of email."} Confirm the permitted contact method before continuing.</p></div>}
        {p.currentCallback && <div className="callback-return"><strong>Scheduled Callback · Due {p.currentCallback.callbackDate} {p.currentCallback.callbackTime}</strong><p>{p.currentCallback.reason}</p><p>Previous: {p.currentCallback.previousCallResult} — {p.currentCallback.previousCallNotes}</p><span>Use {p.currentCallback.phoneType}: {p.currentCallback.phoneNumber}</span></div>}
        {p.isolatedMode && <div className="demo-safety-note"><strong>Simulation only</strong><span>{p.simulationNotice || "No real call or external update will be made."}</span></div>}
        <section className="calling-guide"><div className="section-heading"><div><p className="eyebrow">Calling Guide</p><h3>Campaign guidance</h3></div></div><Tabs values={Object.keys(guide)} value={guideTab} setValue={setGuideTab} label="Calling guide sections" /><div className="guide-content"><ul>{guide[guideTab].map((item) => <li key={item}>{item}</li>)}</ul></div></section>
        <section><h3>Choose a phone number</h3>{p.phones.length ? <div className="phone-grid">{p.phones.map((phone) => p.isolatedMode ? <button type="button" className={`phone-number-card ${p.phoneType === phone.type ? "selected" : ""}`} aria-pressed={p.phoneType === phone.type} key={phone.type} onClick={() => { p.setPhoneType(phone.type); p.onSimulate(); }}><span>{phone.type}</span><strong>{phone.number}</strong>{phone.extension && <small>Extension {phone.extension}</small>}</button> : <a className={`phone-number-card ${p.phoneType === phone.type ? "selected" : ""}`} href={createTelLink(phone.number)} key={phone.type} onClick={() => p.setPhoneType(phone.type)}><span>{phone.type}</span><strong>{phone.number}</strong>{phone.extension && <small>Extension {phone.extension}</small>}</a>)}</div> : <div className="no-phone"><strong>No callable phone number</strong><p>Add an office, direct or mobile number before logging a call.</p></div>}</section>
        <div className="call-action-zone"><label>Call notes<textarea value={p.note} onChange={(event) => p.setNote(event.target.value)} placeholder="Capture the outcome, objection or next step" /></label><div className="disposition-groups"><fieldset><legend>Positive outcome</legend><Button variant="success" onClick={() => p.onLog("Connected")}>Complete · Connected</Button></fieldset><fieldset><legend>Standard outcomes</legend><Button onClick={() => p.onLog("Not connected")}>Not Connected</Button><Button onClick={() => p.onLog("Voicemail")}>Voicemail</Button></fieldset><fieldset><legend>Follow-up</legend><Button variant="warning" onClick={() => p.setShowCallback(true)}>Schedule Callback</Button><Button variant="primary" onClick={p.openSql}>Create SQL</Button></fieldset><fieldset className="exception-actions"><legend>Data-quality exceptions</legend><Button variant="tertiary" onClick={() => p.onLog("Unavailable")}>Contact Unavailable</Button><Button variant="danger" onClick={() => p.onLog("Invalid number")}>Invalid Number</Button></fieldset></div><Button className="next-contact-inline" onClick={p.onNext}>Move to Next Contact →</Button></div>
        <section className="call-history"><h3>Call history</h3><div className="timeline">{history.length ? history.map((log) => <article key={log.id}><span className="timeline-dot" /><div><div><StatusBadge text={log.result} /><time>{new Date(log.timestamp).toLocaleString()}</time></div><p>{log.phoneType} · {log.phoneNumber} · {userName(p.users, log.userId)}</p>{log.note && <blockquote>{log.note}</blockquote>}</div></article>) : <p className="muted">No calls have been logged for this contact.</p>}</div></section>
      </section></div>
    <Drawer open={p.showCallback} title="Schedule Callback" eyebrow="Calling queue" onClose={() => p.setShowCallback(false)} footer={<><Button onClick={() => p.setShowCallback(false)}>Cancel</Button><Button variant="primary" disabled={!p.callbackDate || !p.callbackReason.trim() || !p.selectedPhone} onClick={p.scheduleCallback}>Save Callback</Button></>}><div className="related-record"><strong>{contactName(p.contact)}</strong><span>{p.account.name} · {p.selectedPhone?.type} {p.selectedPhone?.number}</span></div><div className="form-grid"><label>Date<input type="date" value={p.callbackDate} onChange={(event) => p.setCallbackDate(event.target.value)} /></label><label>Time (optional)<input type="time" value={p.callbackTime} onChange={(event) => p.setCallbackTime(event.target.value)} /></label><label className="span-2">Reason<textarea value={p.callbackReason} onChange={(event) => p.setCallbackReason(event.target.value)} /></label></div>{(!p.callbackDate || !p.callbackReason.trim()) && <p className="form-help">Add a callback date and reason to enable saving.</p>}</Drawer>
    <Drawer open={p.showSql} title="Create Sales Qualified Lead" eyebrow="Qualified handoff" wide onClose={() => p.setShowSql(false)} footer={<><Button onClick={() => p.setShowSql(false)}>Cancel</Button><Button variant="primary" disabled={!canSubmitSql({ additionalNotes: p.sqlNotes })} onClick={p.submitSql}>Save SQL</Button></>}><div className="related-record"><strong>{contactName(p.contact)}</strong><span>{p.account.name}</span></div><section className="form-section"><div className="form-grid"><label className="span-2">SQL Notes<textarea rows={8} value={p.sqlNotes} onChange={(event) => p.setSqlNotes(event.target.value)} placeholder="Capture the opportunity, relevant product, current supplier, timing and agreed next step." /></label><label>SQL Priority<select value={p.sqlRank} onChange={(event) => p.setSqlRank(event.target.value as SqlRank)}><option>Gold</option><option>Silver</option><option>Bronze</option></select></label></div></section></Drawer>
  </div>;
}

type TasksProps = { tasks: FollowUpTask[]; setTasks: React.Dispatch<React.SetStateAction<FollowUpTask[]>>; accounts: Account[]; contacts: Contact[]; campaigns: Campaign[]; sqls: SalesQualifiedLead[]; users: User[]; currentUser: User; selectedTaskId: string; setSelectedTaskId: (id: string) => void };
export function Tasks(p: TasksProps) {
  const [scope, setScope] = useState("My Tasks"); const [search, setSearch] = useState(""); const [assigned, setAssigned] = useState("All"); const [status, setStatus] = useState("All"); const [dueState, setDueState] = useState("All"); const [advanced, setAdvanced] = useState(false); const [campaign, setCampaign] = useState("All"); const [priority, setPriority] = useState("All"); const [type, setType] = useState("All"); const [createOpen, setCreateOpen] = useState(false);
  const [draft, setDraft] = useState({ title: "", description: "", campaignId: p.campaigns[0]?.id ?? "", accountId: "", contactId: "", assignedUserId: p.currentUser.id, taskType: "Contact customer" as TaskType, priority: "Medium" as TaskPriority, dueDate: "2026-07-14" });
  const filtered = p.tasks.filter((task) => scope === "My Tasks" ? task.assignedUserId === p.currentUser.id : scope === "Overdue" ? isOverdue(task) : scope === "Due Soon" ? task.dueDate >= TODAY && task.dueDate <= "2026-07-20" && !["Completed", "Cancelled"].includes(task.status) : scope === "Completed" ? task.status === "Completed" : true).filter((task) => `${task.title} ${task.description} ${accountName(p.accounts, task.accountId)} ${contactLabel(p.contacts, task.contactId)}`.toLowerCase().includes(search.toLowerCase()) && (assigned === "All" || task.assignedUserId === assigned) && (status === "All" || task.status === status) && (dueState === "All" || dueState === "Overdue" && isOverdue(task) || dueState === "Today" && task.dueDate === TODAY || dueState === "Upcoming" && task.dueDate > TODAY) && (campaign === "All" || task.campaignId === campaign) && (priority === "All" || task.priority === priority) && (type === "All" || task.taskType === type));
  const selected = filtered.find((task) => task.id === p.selectedTaskId) ?? filtered[0];
  function clearFilters() { setSearch(""); setAssigned("All"); setStatus("All"); setDueState("All"); setCampaign("All"); setPriority("All"); setType("All"); }
  function createTask() { if (!draft.title.trim() || !draft.description.trim() || !draft.campaignId || !draft.assignedUserId || !draft.dueDate) return; const timestamp = new Date().toISOString(); const next: FollowUpTask = { id: `task-${Date.now()}`, title: draft.title.trim(), description: draft.description.trim(), taskType: draft.taskType, assignedUserId: draft.assignedUserId, createdByUserId: p.currentUser.id, campaignId: draft.campaignId, accountId: draft.accountId || undefined, contactId: draft.contactId || undefined, priority: draft.priority, dueDate: draft.dueDate, status: "Open", createdAt: timestamp, updatedAt: timestamp, taskLocation: "Local App", salesforceSyncStatus: "Local Only" }; p.setTasks((items) => [next, ...items]); p.setSelectedTaskId(next.id); setCreateOpen(false); setDraft((value) => ({ ...value, title: "", description: "" })); }
  return <div className="screen"><PageHeader eyebrow="Central work queue" title="Tasks" copy="Find, start and complete follow-up work without mixing it with scheduled callbacks." action={<Button variant="primary" onClick={() => setCreateOpen(true)}>+ Create Task</Button>} /><Tabs values={["My Tasks", "All Campaign Tasks", "Overdue", "Due Soon", "Completed"]} value={scope} setValue={setScope} /><section className="filter-stack"><div className="primary-filters"><label className="search-field">Search tasks<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label><SelectField label="Assigned user" value={assigned} set={setAssigned} options={p.users.map((user) => [user.id, user.name])} /><SelectField label="Status" value={status} set={setStatus} options={["Open", "In Progress", "Completed", "Cancelled"].map((item) => [item, item])} /><SelectField label="Due-date state" value={dueState} set={setDueState} options={["Overdue", "Today", "Upcoming"].map((item) => [item, item])} /><Button variant="tertiary" onClick={() => setAdvanced((open) => !open)}>Advanced Filters {advanced ? "−" : "+"}</Button></div>{advanced && <div className="advanced-filters"><SelectField label="Campaign" value={campaign} set={setCampaign} options={p.campaigns.map((item) => [item.id, item.name])} /><SelectField label="Priority" value={priority} set={setPriority} options={["High", "Medium", "Low"].map((item) => [item, item])} /><SelectField label="Task type" value={type} set={setType} options={taskTypes.map((item) => [item, item])} /></div>}<div className="filter-summary"><span>{filtered.length} tasks</span><Button variant="tertiary" compact onClick={clearFilters}>Reset filters</Button></div></section><div className="master-detail"><div className="task-list">{filtered.length ? filtered.map((task) => <button type="button" className={p.selectedTaskId === task.id ? `selected ${isOverdue(task) ? "overdue-task" : ""}` : isOverdue(task) ? "overdue-task" : ""} key={task.id} onClick={() => p.setSelectedTaskId(task.id)}><span><strong>{task.title}</strong><small>{accountName(p.accounts, task.accountId)} · {contactLabel(p.contacts, task.contactId)}</small><small>{userName(p.users, task.assignedUserId)}</small></span><span><StatusBadge text={isOverdue(task) ? "Overdue" : task.status} /><small>{task.priority} · Due {task.dueDate}</small></span></button>) : <EmptyState title="No tasks match" copy="Adjust the scope or reset the current filters." />}</div>{selected && <section className="detail-panel"><PageHeader eyebrow={selected.taskType} title={selected.title} copy={selected.description} /><dl className="details-list"><div><dt>Assigned</dt><dd>{userName(p.users, selected.assignedUserId)}</dd></div><div><dt>Campaign</dt><dd>{byId(p.campaigns, selected.campaignId)?.name}</dd></div><div><dt>Account / contact</dt><dd>{accountName(p.accounts, selected.accountId)} · {contactLabel(p.contacts, selected.contactId)}</dd></div><div><dt>Related SQL</dt><dd>{selected.sqlId ?? "—"}</dd></div><div><dt>Priority / due</dt><dd>{selected.priority} · {selected.dueDate}</dd></div></dl><footer className="detail-footer"><Button disabled={selected.status !== "Open"} onClick={() => p.setTasks((items) => items.map((task) => task.id === selected.id ? { ...task, status: "In Progress", updatedAt: new Date().toISOString() } : task))}>Start</Button><Button variant="primary" disabled={["Completed", "Cancelled"].includes(selected.status)} onClick={() => p.setTasks((items) => items.map((task) => task.id === selected.id ? { ...task, status: "Completed", completedAt: new Date().toISOString(), updatedAt: new Date().toISOString() } : task))}>Complete</Button></footer></section>}</div>
    <Drawer open={createOpen} title="Create Task" eyebrow="Follow-up work" onClose={() => setCreateOpen(false)} footer={<><Button onClick={() => setCreateOpen(false)}>Cancel</Button><Button variant="primary" disabled={!draft.title.trim() || !draft.description.trim() || !draft.campaignId || !draft.assignedUserId || !draft.dueDate} onClick={createTask}>Create Task</Button></>}><div className="form-grid"><label className="span-2">Task title<input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label><label className="span-2">Instructions<textarea value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label><label>Campaign<select value={draft.campaignId} onChange={(event) => setDraft({ ...draft, campaignId: event.target.value, accountId: "", contactId: "" })}>{p.campaigns.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><label>Assigned user<select value={draft.assignedUserId} onChange={(event) => setDraft({ ...draft, assignedUserId: event.target.value })}>{p.users.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><label>Account<select value={draft.accountId} onChange={(event) => setDraft({ ...draft, accountId: event.target.value, contactId: "" })}><option value="">No account</option>{p.accounts.filter((item) => byId(p.campaigns, draft.campaignId)?.accountIds.includes(item.id)).map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><label>Contact<select value={draft.contactId} onChange={(event) => setDraft({ ...draft, contactId: event.target.value })}><option value="">No contact</option>{p.contacts.filter((item) => !draft.accountId || item.accountId === draft.accountId).map((item) => <option value={item.id} key={item.id}>{contactName(item)}</option>)}</select></label><label>Type<select value={draft.taskType} onChange={(event) => setDraft({ ...draft, taskType: event.target.value as TaskType })}>{taskTypes.map((item) => <option key={item}>{item}</option>)}</select></label><label>Priority<select value={draft.priority} onChange={(event) => setDraft({ ...draft, priority: event.target.value as TaskPriority })}><option>High</option><option>Medium</option><option>Low</option></select></label><label>Due date<input type="date" value={draft.dueDate} onChange={(event) => setDraft({ ...draft, dueDate: event.target.value })} /></label></div></Drawer>
  </div>;
}

export function Callbacks({ callbacks, setCallbacks, accounts, contacts, campaigns, users, currentUser, onCall }: { callbacks: ScheduledCallback[]; setCallbacks: React.Dispatch<React.SetStateAction<ScheduledCallback[]>>; accounts: Account[]; contacts: Contact[]; campaigns: Campaign[]; users: User[]; currentUser: User; onCall: (callback: ScheduledCallback) => void }) {
  const [scope, setScope] = useState("My Callbacks"); const [caller, setCaller] = useState("All"); const [campaign, setCampaign] = useState("All"); const [status, setStatus] = useState("All"); const [date, setDate] = useState(""); const [rescheduleId, setRescheduleId] = useState(""); const [rescheduleDate, setRescheduleDate] = useState(""); const [rescheduleTime, setRescheduleTime] = useState(""); const [cancelId, setCancelId] = useState("");
  const normalized = callbacks.map((item) => ({ ...item, status: effectiveCallbackStatus(item, NOW) }));
  const filtered = normalized.filter((item) => scope === "My Callbacks" ? item.assignedCallerId === currentUser.id : scope === "Available Now" ? item.status === "Available to Call" && !callbackIsOverdue(item, NOW) : scope === "Upcoming" ? item.status === "Scheduled" : scope === "Overdue" ? callbackIsOverdue(item, NOW) : scope === "Completed" ? item.status === "Completed" : true).filter((item) => (caller === "All" || item.assignedCallerId === caller) && (campaign === "All" || item.campaignId === campaign) && (status === "All" || item.status === status) && (!date || item.callbackDate === date));
  const rescheduling = byId(callbacks, rescheduleId); const cancelling = byId(callbacks, cancelId);
  return <div className="screen"><PageHeader eyebrow="Return-to-call queue" title="Scheduled Callbacks" copy="Reach due callbacks from anywhere and return to the exact campaign, account and contact." /><Tabs values={["My Callbacks", "Available Now", "Upcoming", "Overdue", "Completed"]} value={scope} setValue={setScope} /><section className="filter-bar"><SelectField label="Caller" value={caller} set={setCaller} options={users.map((item) => [item.id, item.name])} /><SelectField label="Campaign" value={campaign} set={setCampaign} options={campaigns.map((item) => [item.id, item.name])} /><SelectField label="Status" value={status} set={setStatus} options={["Scheduled", "Available to Call", "Completed", "Rescheduled", "Cancelled"].map((item) => [item, item])} /><label>Date<input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label><Button variant="tertiary" onClick={() => { setCaller("All"); setCampaign("All"); setStatus("All"); setDate(""); }}>Clear filters</Button></section><div className="callback-list">{filtered.length ? filtered.map((item) => { const overdue = callbackIsOverdue(item, NOW); return <article key={item.id} className={overdue ? "overdue-card" : item.status === "Available to Call" ? "available-card" : ""}><div className="callback-time"><StatusBadge text={overdue ? "Overdue" : item.status} /><strong>{item.callbackDate}</strong><span>{item.callbackTime || "Time not set"}</span></div><div><h3>{contactLabel(contacts, item.contactId)}</h3><p>{accountName(accounts, item.accountId)} · {byId(campaigns, item.campaignId)?.name}</p><p>{item.reason}</p><small>Previous: {item.previousCallResult} — {item.previousCallNotes}</small></div><div className="callback-owner"><span>Assigned caller</span><strong>{userName(users, item.assignedCallerId)}</strong><span>{item.phoneType} · {item.phoneNumber}</span></div><div className="row-buttons callback-actions">{item.status === "Available to Call" && <Button variant="primary" onClick={() => onCall(item)}>Call Now</Button>}{["Scheduled", "Available to Call"].includes(item.status) && <><Button onClick={() => { setRescheduleId(item.id); setRescheduleDate(item.callbackDate); setRescheduleTime(item.callbackTime ?? ""); }}>Reschedule</Button><Button variant="tertiary" onClick={() => setCancelId(item.id)}>Cancel</Button></>}</div></article>; }) : <EmptyState title="No callbacks in this view" copy="Try another callback status or clear the filters." />}</div>
    <Drawer open={Boolean(rescheduling)} title="Reschedule Callback" onClose={() => setRescheduleId("")} footer={<><Button onClick={() => setRescheduleId("")}>Cancel</Button><Button variant="primary" disabled={!rescheduleDate} onClick={() => { setCallbacks((items) => items.map((item) => item.id === rescheduleId ? { ...item, callbackDate: rescheduleDate, callbackTime: rescheduleTime || undefined, status: "Scheduled", updatedAt: new Date().toISOString() } : item)); setRescheduleId(""); }}>Save New Time</Button></>}><div className="related-record"><strong>{rescheduling && contactLabel(contacts, rescheduling.contactId)}</strong><span>{rescheduling && accountName(accounts, rescheduling.accountId)}</span></div><div className="form-grid"><label>Date<input type="date" value={rescheduleDate} onChange={(event) => setRescheduleDate(event.target.value)} /></label><label>Time<input type="time" value={rescheduleTime} onChange={(event) => setRescheduleTime(event.target.value)} /></label></div></Drawer>
    <Drawer open={Boolean(cancelling)} title="Cancel Callback" onClose={() => setCancelId("")} footer={<><Button onClick={() => setCancelId("")}>Keep Callback</Button><Button variant="danger" onClick={() => { setCallbacks((items) => items.map((item) => item.id === cancelId ? { ...item, status: "Cancelled", updatedAt: new Date().toISOString() } : item)); setCancelId(""); }}>Cancel Callback</Button></>}><p>Cancel the callback for <strong>{cancelling && contactLabel(contacts, cancelling.contactId)}</strong>? The contact will no longer appear in the active callback queue.</p></Drawer>
  </div>;
}

export function Updates({ campaign, updates, users, currentUser, setUpdates }: { campaign: Campaign; updates: CampaignUpdate[]; users: User[]; currentUser: User; setUpdates: React.Dispatch<React.SetStateAction<CampaignUpdate[]>> }) {
  const [composer, setComposer] = useState(false); const [title, setTitle] = useState(""); const [message, setMessage] = useState(""); const [category, setCategory] = useState<UpdateCategory>("General Update"); const [categoryFilter, setCategoryFilter] = useState("All"); const [pinnedFilter, setPinnedFilter] = useState("All"); const [authorFilter, setAuthorFilter] = useState("All");
  const pinned = updates.filter((item) => item.pinned); const filtered = updates.filter((item) => (categoryFilter === "All" || item.category === categoryFilter) && (pinnedFilter === "All" || (pinnedFilter === "Pinned") === item.pinned) && (authorFilter === "All" || item.authorUserId === authorFilter));
  function post() { if (!title.trim() || !message.trim()) return; setUpdates((items) => [{ id: `update-${Date.now()}`, campaignId: campaign.id, title: title.trim(), message: message.trim(), authorUserId: currentUser.id, createdAt: new Date().toISOString(), category, pinned: false }, ...items]); setTitle(""); setMessage(""); setComposer(false); }
  return <div className="screen"><CampaignContextHeader campaign={campaign} users={users} action={<Button variant="primary" onClick={() => setComposer(true)}>Post Update</Button>} />{pinned.length > 0 && <section className="pinned-updates"><div className="section-heading"><div><p className="eyebrow">Pinned</p><h3>Important campaign updates</h3></div></div><UpdateList updates={pinned} users={users} /></section>}<section className="filter-bar"><SelectField label="Category" value={categoryFilter} set={setCategoryFilter} options={updateCategories.map((item) => [item, item])} /><SelectField label="Pinned" value={pinnedFilter} set={setPinnedFilter} options={[["Pinned", "Pinned only"], ["Not pinned", "Not pinned"]]} /><SelectField label="Author" value={authorFilter} set={setAuthorFilter} options={users.map((item) => [item.id, item.name])} /><Button variant="tertiary" onClick={() => { setCategoryFilter("All"); setPinnedFilter("All"); setAuthorFilter("All"); }}>Clear filters</Button></section><section><div className="section-heading"><div><h3>Update feed</h3><p>{filtered.length} updates</p></div></div><div className="updates-feed">{filtered.length ? filtered.map((item) => <article className={`update-card update-${item.category.toLowerCase().replaceAll(" ", "-")}`} key={item.id}><div><StatusBadge text={item.category} />{item.pinned && <StatusBadge text="Pinned" />}</div><h3>{item.title}</h3><p>{item.message}</p><span>{userName(users, item.authorUserId)} · {new Date(item.createdAt).toLocaleString()}</span>{currentUser.role === "System Admin" && <div className="row-buttons admin-actions"><Button variant="tertiary" compact onClick={() => setUpdates((items) => items.map((candidate) => candidate.id === item.id ? { ...candidate, pinned: !candidate.pinned, editedAt: new Date().toISOString() } : candidate))}>{item.pinned ? "Unpin" : "Pin"}</Button><Button variant="tertiary" compact onClick={() => setUpdates((items) => items.filter((candidate) => candidate.id !== item.id))}>Remove</Button></div>}</article>) : <EmptyState title="No updates match" copy="Clear one or more filters to see the campaign feed." />}</div></section>
    <Drawer open={composer} title="Post Campaign Update" onClose={() => setComposer(false)} footer={<><Button onClick={() => setComposer(false)}>Cancel</Button><Button variant="primary" disabled={!title.trim() || !message.trim()} onClick={post}>Post Update</Button></>}><div className="form-grid"><label className="span-2">Title<input value={title} onChange={(event) => setTitle(event.target.value)} /></label><label>Category<select value={category} onChange={(event) => setCategory(event.target.value as UpdateCategory)}>{updateCategories.map((item) => <option key={item}>{item}</option>)}</select></label><label className="span-2">Message<textarea value={message} onChange={(event) => setMessage(event.target.value)} /></label></div></Drawer>
  </div>;
}

export function Reports({ campaign, campaigns, leaders, tasks, callbacks, sqls, logs, users, onCampaignChange }: { campaign: Campaign; campaigns: Campaign[]; leaders: Leader[]; tasks: FollowUpTask[]; callbacks: ScheduledCallback[]; sqls: SalesQualifiedLead[]; logs: CallLog[]; users: User[]; onCampaignChange: (id: string) => void }) {
  const campaignTasks = tasks.filter((item) => item.campaignId === campaign.id); const campaignCallbacks = callbacks.filter((item) => item.campaignId === campaign.id); const campaignLogs = logs.filter((item) => item.campaignId === campaign.id); const connects = campaignLogs.filter((item) => item.result === "Connected").length; const calls = campaignLogs.filter((item) => item.result !== "Skipped").length;
  return <div className="screen"><PageHeader eyebrow="Campaign reporting" title="Reports" copy="Performance and follow-up metrics for the selected campaign." action={<label className="campaign-switcher">Reporting on<select value={campaign.id} onChange={(event) => onCampaignChange(event.target.value)}>{campaigns.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>} /><CampaignContextHeader campaign={campaign} users={users} /><div className="kpi-strip"><Metric label="Calls" value={calls} /><Metric label="Connects" value={connects} /><Metric label="Connection rate" value={calls ? `${Math.round(connects / calls * 100)}%` : "0%"} /><Metric label="SQLs" value={sqls.filter((item) => item.campaignId === campaign.id).length} /><Metric label="Open tasks" value={campaignTasks.filter((item) => ["Open", "In Progress"].includes(item.status)).length} /><Metric label="Overdue tasks" value={campaignTasks.filter(isOverdue).length} /><Metric label="Available callbacks" value={campaignCallbacks.filter((item) => effectiveCallbackStatus(item, NOW) === "Available to Call").length} /></div><div className="report-grid"><section className="panel"><div className="section-heading"><h3>Caller performance</h3><p title="Connected 4 pts · Voicemail 2 pts · Other completed calls 1 pt · SQLs 5–15 pts">Points reward calling outcomes and SQL quality ⓘ</p></div><div className="leaderboard">{leaders.map((leader, index) => <article key={leader.id}><span>{index + 1}</span><div><strong>{leader.name}</strong><p>{leader.calls} calls · {leader.connects} connects · {leader.sqls} SQLs</p></div><b>{leader.points} pts</b></article>)}</div></section><section className="panel"><h3>SQL results</h3><Metric label="Assigned SQLs" value={sqls.filter((item) => item.campaignId === campaign.id).length} /><Metric label="Gold priority" value={sqls.filter((item) => item.campaignId === campaign.id && item.rank === "Gold").length} /></section><section className="panel"><h3>Follow-up tasks</h3><div className="history-list">{users.map((user) => <article key={user.id}><strong>{user.name}</strong><span>{campaignTasks.filter((item) => item.assignedUserId === user.id && item.status !== "Completed").length} open · {campaignTasks.filter((item) => item.assignedUserId === user.id && isOverdue(item)).length} overdue</span></article>)}</div></section><section className="panel"><h3>Scheduled callbacks</h3><Metric label="Scheduled" value={campaignCallbacks.filter((item) => item.status === "Scheduled").length} /><Metric label="Available" value={campaignCallbacks.filter((item) => effectiveCallbackStatus(item, NOW) === "Available to Call").length} /><Metric label="Overdue" value={campaignCallbacks.filter((item) => callbackIsOverdue(item, NOW)).length} /><Metric label="Completed" value={campaignCallbacks.filter((item) => item.status === "Completed").length} /></section></div></div>;
}

export function Training({ onNavigate, onCampaign }: { onNavigate: (view: CampaignView) => void; onCampaign: () => void }) {
  const steps: { title: string; copy: string; action: string; run: () => void }[] = [{ title: "Choose a campaign", copy: "Confirm status, readiness, ownership and the target market.", action: "Open Campaigns", run: () => onNavigate("campaigns") }, { title: "Review the campaign brief", copy: "Read the objective, talk track, questions, qualification and handoff guidance.", action: "Open Overview", run: onCampaign }, { title: "Select an account and contact", copy: "Use quick views and filters to find the right calling record.", action: "Accounts & Contacts", run: () => onNavigate("campaigns") }, { title: "Place and log the call", copy: "Choose the phone, capture notes and record the correct disposition.", action: "Calling workflow", run: onCampaign }, { title: "Schedule a callback", copy: "Set a date, time and reason when the contact should return to calling.", action: "Open Callbacks", run: () => onNavigate("callbacks") }, { title: "Create an SQL", copy: "Capture the qualification details in SQL Notes and choose the priority.", action: "Review SQL workflow", run: onCampaign }, { title: "Complete follow-up work", copy: "Create follow-up tasks separately when needed, then manage them by priority and due date.", action: "Open Tasks", run: () => onNavigate("tasks") }];
  return <div className="screen training-screen"><PageHeader eyebrow="Caller enablement" title="Training centre" copy="Follow the real campaign workflow from selection through completed follow-up." /><section className="training-flow"><ol>{steps.map((step, index) => <li key={step.title}><span>{String(index + 1).padStart(2, "0")}</span><div><h3>{step.title}</h3><p>{step.copy}</p><Button variant="tertiary" compact onClick={step.run}>{step.action} →</Button></div></li>)}</ol></section><section className="quality-bar"><div><p className="eyebrow">Workflow reminder</p><h3>Callbacks and tasks serve different purposes</h3></div><p>Callbacks control when a contact returns to the calling queue. Tasks track follow-up work and can be created separately from an SQL when needed.</p></section></div>;
}
