import { storageReleasePauseResponse } from "../../../../supabase/functions/_shared/storage-release-pause";
import { createYoutubePublicationWorkerTrigger } from "../../server/publishing/youtube-publication-trigger";

export default async function(request: Request): Promise<Response> {
  const paused = storageReleasePauseResponse(process.env.FORGE_STORAGE_RELEASE_MODE);
  if (paused) return paused;
  const result = await createYoutubePublicationWorkerTrigger({ readEnv: name => process.env[name] })(request);
  // Background responses are discarded by Netlify; retain only the safe result
  // code for operator diagnosis, never request headers, credentials or payloads.
  console.info("youtube_publication_worker", await result.clone().json());
  return result;
}
// Netlify acknowledges background requests before executing the handler. A 202
// response from the platform does not establish trigger or publication authority.
export const config = { background: true };
