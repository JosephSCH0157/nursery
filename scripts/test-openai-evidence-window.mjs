import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateEvidenceWindow } from './lib/openai-evidence-window.mjs';

test('exact UTC window preserves valid bounds', () => {
  assert.deepEqual(validateEvidenceWindow('2026-09-01T00:00:00Z', '2026-10-02T00:00:00Z'), {
    periodStart: 1788220800, periodEnd: 1790899200,
  });
});
test('shell syntax, env-file injection, aliases, rollover and unbounded dates are rejected', () => {
  for (const value of ["'; touch /tmp/injected; #", '$(id)', '`id`', '2026-09-01T00:00:00Z\nEVIL=1',
    'yesterday', '2026-02-30T00:00:00Z', '2026-09-01T00:00:00+00:00', '2026-09-01T00:00:00Z ']) {
    assert.throws(() => validateEvidenceWindow(value, '2026-10-02T00:00:00Z'));
    assert.throws(() => validateEvidenceWindow('2026-09-01T00:00:00Z', value));
  }
  for (const end of ['2026-09-01T00:00:00Z', '2026-08-01T00:00:00Z', '2026-10-02T00:00:01Z']) {
    assert.throws(() => validateEvidenceWindow('2026-09-01T00:00:00Z', end));
  }
});
test('credential workflow never substitutes dispatch input into shell and gates trusted main', () => {
  const workflow = readFileSync('.github/workflows/openai-billing-evidence.yml', 'utf8');
  assert.doesNotMatch(workflow, /date -u -d/);
  assert.equal((workflow.match(/github.ref == 'refs\/heads\/main'/g) ?? []).length, 2);
  assert.match(workflow, /PERIOD_START: \$\{\{ inputs.period_start \}\}/);
  assert.match(workflow, /persist-credentials: false/);
});
