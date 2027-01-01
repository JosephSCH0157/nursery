import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));

function readWorkspaceFile(relativePath: string): string {
  return fs.readFileSync(path.resolve(TEST_DIR, relativePath), "utf8");
}

test("Tongs storage exposes archive review flow and archive-first delete guidance", () => {
  const source = readWorkspaceFile("../src/routes/EpisodeLibrary.tsx")+readWorkspaceFile("../src/routes/episodeInventory.ts");

  assert.match(source, /Archived Episodes/);
  assert.match(source, /Archive removes these episodes from active lists/);
  assert.match(source, /Restore to active/);
  assert.match(source, /Archive before deleting\./);
  assert.match(source, /Delete selected/);
  assert.match(source, /Select all matching/);
  assert.match(source, /archive_reason\?\.startsWith\("deleted:"\)/);
  assert.match(source, /Estimated recoverable storage/);
  assert.match(source, /confirm !== "DELETE"/);
  assert.match(source, /current\.archived_at !== row\.archived_at/);
  assert.match(source, /result\.workpiece_id !== row\.id/);
  assert.match(source, /refresh\(\)/);
  assert.doesNotMatch(source, /Archive Episode \(Coming soon\)/);
});

test("workspace delete rpc requires active episodes to be archived first", () => {
  const migration = readWorkspaceFile("../../../supabase/migrations/20260708165000_tongs_workspace_delete_requires_archived_episodes.sql");

  assert.match(migration, /Archive all episodes before deleting this workspace/);
  assert.match(migration, /and e\.archived_at is null/);
});
