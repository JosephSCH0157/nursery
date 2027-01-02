import { storageReleasePauseResponse } from "../../../../supabase/functions/_shared/storage-release-pause";
import { handleHenry } from "../../server/henry/guide-service";
import { withAdmissionEnforcement } from "../../server/auth/admission-enforcement";

export default function henry(request: Request, context?: { deploy?: { context?: string } }) {
  const paused = storageReleasePauseResponse(process.env.FORGE_STORAGE_RELEASE_MODE);
  if (paused) return Promise.resolve(paused);
  return withAdmissionEnforcement(request, "new_customer_operation", () =>
    handleHenry(request, context?.deploy?.context));
}
