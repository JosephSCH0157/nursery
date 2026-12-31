type Destination = {
  connection_id: string;
  display_label: string;
  external_destination_id: string;
  state: string;
  current_capability_revision_id: string | null;
};

export function youtubeChannels(authorities: unknown, destinations: Destination[]) {
  if (!Array.isArray(authorities)) throw new Error("Missing connection status");
  const google = new Map<string, boolean>();
  for (const row of authorities) {
    if (row?.provider !== "google") continue;
    if (typeof row.provider_connection_id !== "string") throw new Error("Missing connection ID");
    google.set(row.provider_connection_id, row.state === "active" && row.credential_state === "available");
  }
  const channels = new Map<string, { id: string; name: string; connected: boolean; count: number }>();
  for (const d of destinations) {
    if (d.state === "removed" || !google.has(d.connection_id)) continue;
    const id = d.external_destination_id;
    const previous = channels.get(id);
    const connected = google.get(d.connection_id) === true && d.state === "active" && !!d.current_capability_revision_id;
    channels.set(id, {
      id, name: previous?.name ?? d.display_label,
      connected: connected || !!previous?.connected,
      count: (previous?.count ?? 0) + 1,
    });
  }
  return [...channels.values()];
}
