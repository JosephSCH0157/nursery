import { appendFileSync } from 'node:fs';
import { validateEvidenceWindow } from './lib/openai-evidence-window.mjs';

const { periodStart, periodEnd } = validateEvidenceWindow(process.env.PERIOD_START, process.env.PERIOD_END);
appendFileSync(process.env.GITHUB_ENV, `OPENAI_RECONCILIATION_START_TIME=${periodStart}\nOPENAI_RECONCILIATION_END_TIME=${periodEnd}\n`);
