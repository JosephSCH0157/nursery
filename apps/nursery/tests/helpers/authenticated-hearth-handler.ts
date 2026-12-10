import { createClient } from '@supabase/supabase-js';
import { createHearthAiHandler as createHandler } from '../../server/hearth/create-hearth-ai-handler';
import type { HearthRuntimeConfig } from '../../server/hearth/hearth-runtime-config';
import { createHearthResearchRuntime, extractUrlToResearchSource } from './research-runtime-fixture';

/** Existing editorial/financial tests supply synthetic identity and episode
 * authority explicitly. Real authentication/scope denials are tested separately
 * in hearth-security-boundaries.test.mts using the production reader. */
export function createHearthAiHandler(config: HearthRuntimeConfig) {
  return createHandler({
    researchRuntime: createHearthResearchRuntime({ braveApiKey: config.researchApiKey
      || process.env.HEARTH_RESEARCH_API_KEY || process.env.HEARTH_RESEARCH_BRAVE_API_KEY
      || process.env.BRAVE_SEARCH_API_KEY || process.env.BRAVE_API_KEY || null }),
    researchSourceExtractor: extractUrlToResearchSource,
    ...(config.supabaseServiceRoleKey ? {} : {
      resolveUserIdForAccessToken: async () => '44444444-4444-4444-8444-444444444444',
    }),
    authorizeEpisodeForAccessToken: async args => createClient(
      args.supabaseUrl || 'https://authority.invalid', args.apiKey || 'synthetic-key', {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${args.accessToken}` } },
      }),
    ...config,
  });
}
