import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  campaignOutcomeAfterCall,
  campaignOutcomeAfterSql,
  campaignOutcomes,
  hasUnsavedCallChanges,
  isInNormalCallingQueue,
  prepareCallSave,
  reopenCampaignContact,
} from "../app/lib/workflow.ts";

const root = new URL("../", import.meta.url);
const [app, ui, types, fixtures] = await Promise.all([
  readFile(new URL("app/campaign-app.tsx", root), "utf8"),
  readFile(new URL("app/campaign-ui.tsx", root), "utf8"),
  readFile(new URL("app/lib/campaignTypes.ts", root), "utf8"),
  readFile(new URL("app/lib/fixtureFactory.ts", root), "utf8"),
]);

function save(overrides = {}) {
  return prepareCallSave({
    id: "call-1", campaignId: "campaign-1", accountId: "account-1", contactId: "contact-1",
    userId: "user-1", phoneType: "Direct", phoneNumber: "555-0100", result: "Connected",
    note: "Agreed next step", callbackRequired: false, timestamp: "2026-07-27T12:00:00.000Z",
    existingOutcome: "Not Called", advance: false, ...overrides,
  });
}

test("1. outcome controls only select an outcome", () => {
  assert.match(ui, /onClick=\{\(\) => p\.onOutcomeChange\(result\)\}/);
  assert.doesNotMatch(ui, /onClick=\{\(\) => p\.onSave\(result\)\}/);
});
test("2. Save Call prepares exactly one call record", () => assert.equal(save().callLogs.length, 1));
test("3. Save & Next prepares one record and one advance signal", () => {
  const result = save({ advance: true });
  assert.equal(result.callLogs.length, 1); assert.equal(result.advance, true);
  assert.match(app, /if \(advance\) window\.setTimeout\(\(\) => nextContact\(true\), 0\)/);
});
test("4. repeated submissions are guarded synchronously", () => {
  assert.match(app, /if \(savingRef\.current/);
  assert.match(app, /savingRef\.current = true/);
});
test("5. notes are part of the call record", () => assert.equal(save({ note: "  Call Thursday morning.  " }).callLogs[0].note, "Call Thursday morning."));
test("6. Connected upgrades the campaign outcome", () => assert.equal(campaignOutcomeAfterCall("Not Called", "Connected"), "Connected"));
test("7. Bronze SQL creates the Bronze campaign outcome", () => assert.equal(campaignOutcomeAfterSql("Not Connected", "Bronze"), "SQL · Bronze"));
test("8. Silver SQL creates the Silver campaign outcome", () => assert.equal(campaignOutcomeAfterSql("Connected", "Silver"), "SQL · Silver"));
test("9. Gold SQL creates the Gold campaign outcome", () => assert.equal(campaignOutcomeAfterSql("Voicemail", "Gold"), "SQL · Gold"));
test("10. successful SQL records one Connected call for reporting", () => {
  assert.match(app, /persistCall\("Connected", callbackRequired/);
  assert.match(app, /connects: userLogs\.filter\(\(log\) => log\.result === "Connected"\)\.length/);
});
test("11. adding callback leaves Silver SQL unchanged", () => assert.equal(campaignOutcomeAfterCall("SQL · Silver", "Connected"), "SQL · Silver"));
test("12. clearing callback does not participate in outcome calculation", () => {
  const result = save({ existingOutcome: "SQL · Silver", callbackRequired: false, result: "Voicemail" });
  assert.equal(result.campaignOutcome, "SQL · Silver"); assert.equal(result.callbackRequired, false);
});
test("13. later voicemail preserves Gold SQL", () => assert.equal(campaignOutcomeAfterCall("SQL · Gold", "Voicemail"), "SQL · Gold"));
test("14. later voicemail remains an individual history record", () => {
  const result = save({ existingOutcome: "SQL · Gold", result: "Voicemail" });
  assert.equal(result.callLogs[0].result, "Voicemail"); assert.equal(result.campaignOutcome, "SQL · Gold");
});
test("15. unsuccessful attempts use Not Connected and no Unavailable outcome", () => {
  assert.ok(campaignOutcomes.includes("Not Connected")); assert.ok(!campaignOutcomes.includes("Unavailable"));
  assert.doesNotMatch(types, /type CallResult =[^;]*Unavailable/);
});
test("16. No Action Required leaves the normal queue", () => assert.equal(isInNormalCallingQueue({ campaignOutcome: "No Action Required", callbackRequired: false }), false));
test("17. reopening No Action Required returns Not Called", () => assert.equal(reopenCampaignContact(), "Not Called"));
test("18. Invalid Number leaves the normal queue", () => assert.equal(isInNormalCallingQueue({ campaignOutcome: "Invalid Number", callbackRequired: false }), false));
test("19. reopening Invalid Number returns Not Called", () => assert.equal(reopenCampaignContact(), "Not Called"));
test("20. callback-required contacts are selected for Callback List", () => {
  assert.match(ui, /contactStates\.filter\(\(state\) => state\.callbackRequired\)/);
  assert.equal(isInNormalCallingQueue({ campaignOutcome: "Connected", callbackRequired: true }), true);
});
test("21. callback contacts have no date gate", () => {
  assert.doesNotMatch(ui, /callbackDate|callbackTime/);
  assert.match(ui, /Every contact flagged Callback Required is available now/);
});
test("22. callback date and time controls are absent", () => assert.doesNotMatch(ui, /Reschedule Callback|type="time"|callbackDate/));
test("23. Callback is not a campaign outcome", () => {
  assert.ok(!campaignOutcomes.includes("Callback"));
  assert.doesNotMatch(types, /CampaignOutcome[\s\S]*\| "Callback"/);
});
test("24. callback updates never overwrite existing SQL", () => {
  const callbackUpdater = app.match(/function setGridCallback[\s\S]*?\n  function reopenContact/)?.[0] ?? "";
  assert.match(callbackUpdater, /\{ callbackRequired: required \}/);
  assert.doesNotMatch(callbackUpdater, /campaignOutcome:/);
  assert.equal(campaignOutcomeAfterCall("SQL · Bronze", "Not Connected"), "SQL · Bronze");
});
test("25. cancelling the SQL drawer invokes no save", () => {
  assert.match(ui, /onClick=\{\(\) => p\.setShowSql\(false\)\}>Cancel/);
  assert.doesNotMatch(ui, /onClose=\{p\.submitSql\}/);
});
test("26. opening and cancelling SQL preserves call notes", () => {
  assert.match(app, /function openSql\(\).*setSqlNotes\(note\)/);
  assert.match(ui, /onClose=\{\(\) => p\.setShowSql\(false\)\}/);
  assert.match(ui, /onClick=\{\(\) => p\.setShowSql\(false\)\}>Cancel/);
});
test("27. outcome, notes, and callback changes are unsaved changes", () => {
  assert.equal(hasUnsavedCallChanges({ selectedOutcome: "Voicemail", note: "", callbackRequired: false, initialCallbackRequired: false }), true);
  assert.equal(hasUnsavedCallChanges({ note: "note", callbackRequired: false, initialCallbackRequired: false }), true);
  assert.equal(hasUnsavedCallChanges({ note: "", callbackRequired: true, initialCallbackRequired: false }), true);
  assert.match(app, /You have unsaved call changes/);
});
test("sample data demonstrates every campaign outcome and Silver callback", () => {
  for (const outcome of campaignOutcomes) assert.match(fixtures, new RegExp(outcome.replace("·", "·")));
  assert.match(fixtures, /\["contact-3","SQL · Silver",true\]/);
});
