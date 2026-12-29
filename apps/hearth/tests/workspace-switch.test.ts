import assert from "node:assert/strict";
import test from "node:test";
import { workspaceSwitchBlockReason } from "../src/routes/hearth-shell/workspace-switch";

const clean = { conflict: false, busy: false, unsaved: false, visualSaveFailed: false, chatDraft: "" };

test("Hearth protects outstanding edits and allows switching after resolution", () => {
  assert.match(workspaceSwitchBlockReason({ ...clean, unsaved: true })!, /Save/);
  assert.match(workspaceSwitchBlockReason({ ...clean, busy: true })!, /Wait/);
  assert.match(workspaceSwitchBlockReason({ ...clean, visualSaveFailed: true })!, /Visuals/);
  assert.match(workspaceSwitchBlockReason({ ...clean, conflict: true, unsaved: true })!, /conflict/);
  assert.match(workspaceSwitchBlockReason({ ...clean, chatDraft: "question" })!, /chat draft/);
  assert.equal(workspaceSwitchBlockReason({ ...clean, chatDraft: "  " }), null);
  assert.equal(workspaceSwitchBlockReason(clean), null);
});
