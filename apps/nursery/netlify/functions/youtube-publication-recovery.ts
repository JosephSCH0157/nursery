import { createYoutubePublicationRecoveryTrigger, type PublicationScheduleContext } from "../../server/publishing/youtube-publication-trigger";

export default async function(_request: Request, context: PublicationScheduleContext): Promise<Response> {
  return createYoutubePublicationRecoveryTrigger({ readEnv: name => process.env[name] })(context);
}
// Scheduled functions have no public URL. Keep the existing recovery cadence;
// only wake the background function here, rather than draining a long job inline.
export const config = { schedule: "*/5 * * * *" };
