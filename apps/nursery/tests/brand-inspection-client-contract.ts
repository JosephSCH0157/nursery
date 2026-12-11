// Compile the Edge factory against the repository's real Supabase SDK surface.
import { createClient } from "@supabase/supabase-js";
import { createBrandMediaInspector } from "../../../supabase/functions/inspect-brand-media/handler";
export const inspectionFactoryContract = createBrandMediaInspector({createClient,readEnv:()=>undefined});
