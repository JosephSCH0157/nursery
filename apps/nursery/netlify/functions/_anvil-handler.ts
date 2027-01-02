import { storageReleasePauseResponse } from "../../../../supabase/functions/_shared/storage-release-pause";
import {
  createAnvilWhisperHandler,
  resolveAnvilWhisperRuntimeConfig,
} from "../../server/anvil/create-anvil-whisper-handler";
import { withAdmissionEnforcement } from "../../server/auth/admission-enforcement";

import { resolveOwnerRuntimeEnvironment } from "../../server/accounting/owner-runtime-environment";

const config = resolveAnvilWhisperRuntimeConfig();

export function createNetlifyAnvilFunction(pathname: string) {
  return async function netlifyAnvilFunction(
    request: Request, context?: { deploy?: { context?: string } },
  ): Promise<Response> {
    const paused = storageReleasePauseResponse(process.env.FORGE_STORAGE_RELEASE_MODE);
    if (paused) return paused;
    let runtimeEnvironment;
    try {
      // Only POST can start paid work. Never infer a billing route from NODE_ENV.
      runtimeEnvironment = resolveOwnerRuntimeEnvironment(context?.deploy?.context, request.method === "POST");
    } catch {
      return Response.json({ error: "Anvil runtime unavailable" }, { status: 503 });
    }
    const handler = createAnvilWhisperHandler({ ...config, runtimeEnvironment });
    const url = new URL(request.url);
    url.pathname = pathname;
    url.search = new URL(request.url).search;
    const forwarded = new Request(url.toString(), request);
    return withAdmissionEnforcement(
      request,
      "new_customer_operation",
      () => handler(forwarded),
    );
  };
}
