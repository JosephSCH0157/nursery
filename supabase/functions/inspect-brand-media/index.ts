import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createBrandMediaInspector } from "./handler.ts";
serve(createBrandMediaInspector({readEnv:name=>Deno.env.get(name),createClient}));
