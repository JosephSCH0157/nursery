import { handleHenry } from "../../server/henry/guide-service";
import { withAdmissionEnforcement } from "../../server/auth/admission-enforcement";

export default function henry(request: Request, context?: { deploy?: { context?: string } }) {
  return withAdmissionEnforcement(request, "new_customer_operation", () =>
    handleHenry(request, context?.deploy?.context));
}
