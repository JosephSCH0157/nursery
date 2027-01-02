export function withdrawalIds(authorities: unknown): string[] {
  if (!Array.isArray(authorities)) throw new Error("Missing connection status");
  const ids = new Set<string>();
  for (const row of authorities) {
    if (typeof row?.provider !== "string") throw new Error("Invalid provider");
    if (row.provider !== "google" || row.state === "revoked" || row.state === "disconnected") continue;
    if (!row.provider_connection_id || typeof row.provider_connection_id !== "string") throw new Error("Missing connection ID");
    ids.add(row.provider_connection_id);
  }
  return [...ids];
}

type Destination = {
  id?: string;
  connection_id: string;
  display_label: string;
  external_destination_id: string;
  state: string;
  current_capability_revision_id: string | null;
};

export type YoutubeChannel = {
  id: string;
  name: string;
  connected: boolean;
  connectionIds: string[];
  destinationIds?: string[];
};

export function youtubeChannels(authorities: unknown, destinations: Destination[]) {
  if (!Array.isArray(authorities)) throw new Error("Missing connection status");
  const google = new Map<string, boolean>();
  for (const row of authorities) {
    if (row?.provider !== "google" || ["revoked", "disconnected", "pending_authorization"].includes(row.state)) continue;
    if (typeof row.provider_connection_id !== "string") throw new Error("Missing connection ID");
    google.set(row.provider_connection_id, row.state === "active" && row.credential_state === "available");
  }
  const channels = new Map<string, YoutubeChannel>();
  for (const d of destinations) {
    if (d.state === "removed" || !google.has(d.connection_id)) continue;
    const id = d.external_destination_id;
    const previous = channels.get(id);
    const connected = google.get(d.connection_id) === true && d.state === "active" && !!d.current_capability_revision_id;
    channels.set(id, {
      id, name: previous?.name ?? d.display_label,
      connected: connected || !!previous?.connected,
      connectionIds: [...new Set([...(previous?.connectionIds ?? []), d.connection_id])],
      ...(connected && d.id ? { destinationIds: [...new Set([...(previous?.destinationIds ?? []), d.id])] }
        : previous?.destinationIds ? { destinationIds: previous.destinationIds } : {}),
    });
  }
  return [...channels.values()];
}

export function removalPrompt(channel: YoutubeChannel, channels: YoutubeChannel[]) {
  const shared = channels.filter(other => other.id !== channel.id &&
    other.connectionIds.some(id => channel.connectionIds.includes(id)));
  const count = channel.connectionIds.length;
  return [
    `Remove ${channel.name} (${channel.id}) from Forge?`,
    `This disconnects ${count === 1 ? "one saved connection" : "all " + count + " saved connections"}. Workspaces using them may lose publishing access.`,
    ...shared.map(other => `Also disconnects shared access for ${other.name} (${other.id}).`),
    "Google may require you to reconnect other channels using the same Google account.",
    "This does not erase stored YouTube data or remove videos. Contact support to track deletion.",
  ].join("\n\n");
}

export async function disconnectChannel(channel: YoutubeChannel, token: string, request = fetch) {
  if (!token || !channel.connectionIds.length) throw new Error("Missing authorization");
  const results = await Promise.allSettled(channel.connectionIds.map(async connectionId => {
    const response = await request("/.netlify/functions/publishing-youtube-disconnect", {
      method: "POST", redirect: "error", credentials: "same-origin", cache: "no-store",
      headers: { authorization: "Bearer " + token, "content-type": "application/json" },
      body: JSON.stringify({ connection_id: connectionId }),
    });
    if (!response.ok) throw new Error("Disconnect failed");
    const data = await response.json();
    if (data?.ok !== true || data.connection_id !== connectionId || data.connection_state !== "revoked") {
      throw new Error("Disconnect not confirmed");
    }
    return data.provider_revocation_confirmed === true;
  }));
  const googleConfirmed = results.every(result => result.status === "fulfilled" && result.value);
  return { complete: results.every(result => result.status === "fulfilled"), googleConfirmed };
}
