import type { Workspace } from "@barstock/lib/tongs-api";
import { groupWorkspacesBySource, workspaceSelectOptionLabel } from "../lib/workspaces/workspaceLabel";

type Props = {
  workspaces: Workspace[];
  value: string;
  disabled: boolean;
  placeholder: string;
  trial?: boolean;
  onSelect: (id: string) => void;
  onCreate?: () => void;
};

export function WorkspaceSelect({ workspaces, value, disabled, placeholder, trial, onSelect, onCreate }: Props) {
  const { personal, shared } = groupWorkspacesBySource(workspaces);
  const option = (workspace: Workspace) => (
    <option key={workspace.id} value={workspace.id}>{workspaceSelectOptionLabel(workspace)}</option>
  );
  return (
    <select
      className="appshell-workspace-select"
      aria-label="Workspace"
      value={value}
      disabled={disabled}
      onChange={event => {
        const id = event.currentTarget.value;
        if (id === "__create__") onCreate?.();
        else if (id !== value && workspaces.some(workspace => workspace.id === id)) onSelect(id);
      }}
    >
      <option value="" disabled>{placeholder}</option>
      {trial ? workspaces.map(option) : (
        <>
          {personal.length > 0 && <optgroup label="Personal">{personal.map(option)}</optgroup>}
          {shared.length > 0 && <optgroup label="Shared with You">{shared.map(option)}</optgroup>}
        </>
      )}
      {onCreate && <option value="__create__">+ Create workspace...</option>}
    </select>
  );
}
