import { authorizedScope, confirmFolder, resolveFolder, selectedFolder } from "@forge/shared/device-folders";
type MirrorWriteFailureReason =
  | "missing_workpiece_id"
  | "missing_script_path"
  | "missing_registry"
  | "missing_target"
  | "missing_handle"
  | "permission_denied"
  | "write_failed";

export type MirrorApprovedScriptResult =
  | {
      ok: true;
      workspaceId: string;
      vaultKey: string;
      relativePath: string;
    }
  | {
      ok: false;
      workspaceId: string;
      reason: MirrorWriteFailureReason;
      message: string;
    };

function readString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : null;
}

async function ensureWritePermission(handle: FileSystemDirectoryHandle): Promise<boolean> {
  const opts = { mode: "readwrite" } as const;
  const anyHandle = handle as FileSystemDirectoryHandle & {
    queryPermission?: (options: { mode: "readwrite" | "read" }) => Promise<PermissionState>;
    requestPermission?: (options: { mode: "readwrite" | "read" }) => Promise<PermissionState>;
  };
  if (anyHandle.queryPermission && (await anyHandle.queryPermission(opts)) === "granted") return true;
  if (anyHandle.requestPermission && (await anyHandle.requestPermission(opts)) === "granted") return true;
  return false;
}

function sanitizePathSegment(segment: string): string {
  const trimmed = segment.trim();
  if (!trimmed) return "";
  if (trimmed === "." || trimmed === "..") return "";
  return trimmed.replace(/[<>:"/\\|?*\x00-\x1F]/g, "_");
}

function normalizeRelativePath(workpieceId: string, scriptPath: string): string | null {
  const episodeId = sanitizePathSegment(workpieceId);
  if (!episodeId) return null;

  const scriptSegments = scriptPath
    .split("/")
    .map((segment) => sanitizePathSegment(segment))
    .filter((segment) => segment.length > 0);

  if (scriptSegments.length === 0) return null;

  return ["workpieces", episodeId, ...scriptSegments].join("/");
}

async function writeMirrorFile(
  root: FileSystemDirectoryHandle,
  relativePath: string,
  text: string,
): Promise<void> {
  const parts = relativePath.split("/").filter((segment) => segment.length > 0);
  const fileName = parts.pop();
  if (!fileName) throw new Error("Missing mirror file name.");

  let current = root;
  for (const part of parts) {
    current = await current.getDirectoryHandle(part, { create: true });
  }

  const fileHandle = await current.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(text);
  await writable.close();
}

export async function mirrorApprovedScriptToLocal(args: {
  workspaceId?: string | null;
  workpieceId: string;
  scriptPath: string;
  scriptText: string;
}): Promise<MirrorApprovedScriptResult> {
  const workspaceId = args.workspaceId ?? "";
  const workpieceId = readString(args.workpieceId);
  const scriptPath = readString(args.scriptPath);

  if (!workpieceId) {
    return {
      ok: false,
      workspaceId,
      reason: "missing_workpiece_id",
      message: "Missing workpiece id.",
    };
  }
  if (!scriptPath) {
    return {
      ok: false,
      workspaceId,
      reason: "missing_script_path",
      message: "Missing script path.",
    };
  }

  const scope = await authorizedScope(workspaceId).catch(() => null);
  if (!scope) return { ok: false, workspaceId, reason: "missing_registry", message: "Verify your workspace and device folders." };
  let targetVaultKey: string | undefined;
  try { targetVaultKey = selectedFolder(scope, "scripts")?.key; }
  catch { return { ok: false, workspaceId, reason: "missing_registry", message: "Reselect the scripts folder." }; }
  if (!targetVaultKey) {
    return {
      ok: false,
      workspaceId,
      reason: "missing_target",
      message: "Scripts mirror/local folder is not configured.",
    };
  }

  let handle: FileSystemDirectoryHandle | null = null;
  try {
    handle = await resolveFolder(scope, "scripts", targetVaultKey);
  } catch (err) {
    return {
      ok: false,
      workspaceId,
      reason: "missing_handle",
      message: err instanceof Error ? err.message : "Unable to read scripts folder handle.",
    };
  }
  if (!handle) {
    return {
      ok: false,
      workspaceId,
      reason: "missing_handle",
      message: "Scripts folder handle not found.",
    };
  }

  const hasPermission = await ensureWritePermission(handle);
  if (!hasPermission) {
    return {
      ok: false,
      workspaceId,
      reason: "permission_denied",
      message: "Scripts folder permission was not granted.",
    };
  }

  const relativePath = normalizeRelativePath(workpieceId, scriptPath);
  if (!relativePath) {
    return {
      ok: false,
      workspaceId,
      reason: "missing_script_path",
      message: "Script path was invalid.",
    };
  }

  try {
    await confirmFolder(scope, "scripts", targetVaultKey);
    await writeMirrorFile(handle, relativePath, args.scriptText);
    return {
      ok: true,
      workspaceId,
      vaultKey: targetVaultKey,
      relativePath,
    };
  } catch (err) {
    return {
      ok: false,
      workspaceId,
      reason: "write_failed",
      message: err instanceof Error ? err.message : "Mirror write failed.",
    };
  }
}
