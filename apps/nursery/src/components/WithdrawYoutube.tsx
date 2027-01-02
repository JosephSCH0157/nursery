import { useState } from "react";
import { supabase, tongsSupabase } from "../lib/supabase";
import { disconnectChannel, withdrawalIds } from "../lib/youtube-status";

// No workspace, plan, destination, or new-operation admission is needed to withdraw.
export default function WithdrawYoutube({ onChange }: { onChange?: () => void }) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  async function withdraw() {
    setBusy(true);
    setStatus("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error();
      async function inventory() {
        const { data, error } = await tongsSupabase.rpc("get_my_publishing_connection_authorities");
        const current = await supabase.auth.getSession();
        if (error || current.data.session?.user.id !== session?.user.id) throw new Error();
        return withdrawalIds(data);
      }
      const connectionIds = await inventory();
      if (!connectionIds.length) {
        setStatus("No remaining YouTube connections found. Check Google permissions separately.");
        return;
      }
      if (!window.confirm("Remove all " + connectionIds.length + " saved or pending YouTube connections from this Forge account? This affects every linked channel and workspace. Published videos remain on YouTube. Stored data deletion is separate.")) return;
      const current = await supabase.auth.getSession();
      if (current.data.session?.user.id !== session.user.id) throw new Error();
      const result = await disconnectChannel({ id: "all", name: "YouTube", connected: false, connectionIds }, current.data.session.access_token);
      onChange?.();
      if (!result.complete || (await inventory()).length) throw new Error();
      setStatus("All listed connections removed from Forge. " +
        (result.googleConfirmed ? "Google confirmed revocation." : "Google revocation unconfirmed. Check Google permissions.") +
        " Data deletion has not been verified.");
    } catch {
      setStatus("Removal unconfirmed. Check Google permissions and contact support.");
    } finally {
      setBusy(false);
    }
  }
  return <div>
    <button type="button" disabled={busy} onClick={() => void withdraw()}>{busy ? "Checking connections…" : "Remove all YouTube connections"}</button>
    <p role="status">{status}</p>
    <a href="https://security.google.com/settings/security/permissions">Google permissions</a> · <a href="mailto:support@podcastersforge.com?subject=YouTube%20data%20deletion">Request data deletion</a>
  </div>;
}
