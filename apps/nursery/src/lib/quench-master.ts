export { finalMaster, verifiedMaster, type MasterRef } from "../../../hammer/src/lib/verifiedMaster";

export function episodeNotes(title: string, description: string, tags: string[]) {
  if (!title.trim() || !description.trim() || description === "Canonical release metadata is incomplete."
      || /^Release [0-9a-f]{8}$/i.test(title)) return null;
  return [title.trim(), description.trim(), tags.length ? "Tags: " + tags.join(", ") : ""].filter(Boolean).join("\n\n");
}
