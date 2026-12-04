import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

const previous = readFileSync(new URL('../../../supabase/migrations/20261011120000_tongs_hammer_cleanup_review_decisions.sql', import.meta.url), 'utf8');
const migration = readFileSync(new URL('../../../supabase/migrations/20261203234235_tongs_cleanup_review_bounded_conflicts.sql', import.meta.url), 'utf8');
const body = s => s.slice(s.indexOf('returns jsonb language plpgsql security definer'), s.indexOf('end $$;', s.indexOf('returns jsonb language plpgsql security definer')) + 7);

test('cleanup evidence conflicts change only three deterministic SQLSTATEs', () => {
  assert.equal((body(previous).match(/errcode='40001'/g) ?? []).length, 3);
  assert.equal(body(migration), body(previous).replaceAll("errcode='40001'", "errcode='PT409'"));
  for (const message of ['cleanup_review_identity_conflict', 'cleanup_review_basis_unavailable', 'cleanup_review_evidence_unavailable']) {
    assert.ok(migration.includes(`raise exception '${message}' using errcode='PT409'`));
  }
});

test('real serialization errors propagate; authorization, locks and service-only execution stay intact', () => {
  assert.doesNotMatch(body(migration), /exception\s+when|when\s+serialization_failure|when\s+others/i);
  assert.match(body(migration), /cleanup_review_forbidden' using errcode='42501'/);
  assert.equal((body(migration).match(/for update/g) ?? []).length, 1);
  assert.equal((body(migration).match(/for share/g) ?? []).length, 3);
  assert.match(migration, /owner to postgres/);
  assert.match(migration, /revoke all on function[^;]+from public,anon,authenticated/);
  assert.match(migration, /grant execute on function[^;]+to service_role/);
  assert.doesNotMatch(migration, /alter table|create table|create policy|grant[^;]+to authenticated/i);
  assert.match(migration, /\nbegin;[\s\S]+\ncommit;\s*$/);
});
