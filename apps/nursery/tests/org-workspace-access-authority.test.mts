import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const repoUrl = new URL("../src/features/orgs/data/workspaceAccessRepo.ts", import.meta.url);

test("organization member loading uses the canonical Tongs RPC", async () => {
  const source = await readFile(repoUrl, "utf8");

  assert.match(source, /schema\(["']tongs["']\)/);
  assert.match(source, /rpc\(["']list_org_members["']/);
  assert.match(source, /user_email/);
});

test("organization member loading never depends on the legacy public profiles table", async () => {
  const source = await readFile(repoUrl, "utf8");

  assert.doesNotMatch(source, /from\(["']profiles["']\)/);
  assert.doesNotMatch(source, /loadProfilesByUserId/);
});

test("org access mutations use checked authority and never accept browser attribution", async () => {
  const calls: Array<{ name: string; args: Record<string, unknown> }> = [];
  let denied = false;
  const client = {
    from: () => ({ select: () => {
      const query = { eq: () => query, maybeSingle: async () => ({ data: { id: 'workspace', user_id: 'target' }, error: null }) };
      return query;
    } }),
    rpc: async (name: string, args: Record<string, unknown>) => {
      calls.push({ name, args });
      return { error: denied ? { message: 'Owner membership is protected' } : null };
    },
  };
  const source = await readFile(repoUrl, 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const exports: Record<string, (...args: unknown[]) => Promise<unknown>> = {};
  runInNewContext(compiled, { exports, require: (name: string) => name.includes('supabase')
    ? { supabase: { schema: () => client } } : { normalizeOrgRole: (v: unknown) => v, normalizeWorkspaceAccessRole: (v: unknown) => v } });
  await exports.upsertWorkspaceMembership('org', { workspaceId: 'workspace', userId: 'target', role: 'editor' }, 'forged-actor');
  await exports.revokeWorkspaceMembership('org', 'workspace', 'target');
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
    { name: 'set_org_workspace_membership', args: { p_org_id: 'org', p_workspace_id: 'workspace', p_user_id: 'target', p_role: 'editor' } },
    { name: 'set_org_workspace_membership', args: { p_org_id: 'org', p_workspace_id: 'workspace', p_user_id: 'target', p_role: null } },
  ]);
  denied = true;
  await assert.rejects(exports.revokeWorkspaceMembership('org', 'workspace', 'target'), /Owner membership is protected/);
});
