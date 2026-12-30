import { execFileSync } from 'node:child_process';
const env = process.env;
const target = env.FORGE_RELEASE_TARGET;
let approved = false;
if (env.NETLIFY === 'true' && env.SITE_ID === 'd5c7485d-35eb-4c66-b22d-410b09b38a73'
    && env.CONTEXT === 'production' && env.BRANCH === 'main'
    && (target === env.COMMIT_REF || target === 'automatic-main')
    && !env.INCOMING_HOOK_URL && !env.INCOMING_HOOK_TITLE && !env.INCOMING_HOOK_BODY
    && /^[0-9a-f]{40}$/.test(env.COMMIT_REF ?? '')) {
  try {
    approved = execFileSync('git', ['rev-parse', 'HEAD'], {encoding:'utf8'}).trim() === env.COMMIT_REF;
  } catch {
    approved = false;
  }
}
const mode = process.argv[2];
if (!approved) console.log('Forge production release remains held.');
// Ignore exits zero to skip. The build command independently checks eligibility.
process.exitCode = mode === '--ignore' ? (approved ? 1 : 0)
  : mode === '--build' && approved ? 0 : 1;
