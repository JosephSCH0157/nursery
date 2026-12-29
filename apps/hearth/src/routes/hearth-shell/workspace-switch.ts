export function workspaceSwitchBlockReason(state: {
  conflict: boolean;
  busy: boolean;
  unsaved: boolean;
  visualSaveFailed: boolean;
  chatDraft: string;
}): string | null {
  if (state.conflict) return "Resolve the draft conflict before switching workspaces.";
  if (state.busy) return "Wait for processing and saves to finish before switching workspaces.";
  if (state.unsaved) return "Save or resolve outstanding edits before switching workspaces.";
  if (state.visualSaveFailed) return "Check the failed save in Visuals before switching workspaces.";
  if (state.chatDraft.trim()) return "Send or clear the chat draft before switching workspaces.";
  return null;
}
