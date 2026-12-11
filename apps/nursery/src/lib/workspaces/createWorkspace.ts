import { supabase } from "../supabase";

/** Creation and owner membership are one authorized database transaction. */
export async function createWorkspace(name: string, orgId?: string): Promise<string> {
  const args = orgId === undefined ? { _name: name } : { _name: name, _org_id: orgId };
  const { data, error } = await supabase.schema("tongs")
    .rpc("create_workspace_with_owner", args).single();
  if (error) throw error;
  if (!data || typeof data.id !== "string" || !data.id.trim()) {
    throw new Error("Workspace creation did not return a workspace.");
  }
  return data.id;
}
