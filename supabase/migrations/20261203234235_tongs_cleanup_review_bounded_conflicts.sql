-- Forward-only shared tail for historical-v1 and baseline-v1.
-- These three conflicts cannot succeed by retrying the same transaction.
-- Do not catch/translate PostgreSQL serialization_failure: real 40001 errors propagate.
begin;

create or replace function tongs.read_cleanup_review_basis(p_actor uuid,p_workspace uuid,p_workpiece uuid,p_revision uuid,p_write boolean default false)
returns jsonb language plpgsql security definer set search_path=pg_catalog,tongs as $$
declare r tongs.recording_revisions%rowtype; c tongs.canonical_recordings%rowtype; e tongs.episodes%rowtype;
  t tongs.workpiece_files%rowtype; m tongs.workpiece_files%rowtype; h tongs.workpiece_files%rowtype; role_rank integer;
begin
  select case when w.created_by=p_actor then 40 else tongs.workspace_role_rank(wm.role) end into role_rank
    from tongs.workspaces w left join tongs.workspace_members wm on wm.workspace_id=w.id and wm.user_id=p_actor where w.id=p_workspace;
  if p_actor is null or coalesce(role_rank,0)<(case when p_write then 20 else 10 end) then raise exception 'cleanup_review_forbidden' using errcode='42501'; end if;
  -- Lock order: revision, episode, recording, then registry paths lexically.
  select * into r from tongs.recording_revisions where id=p_revision and workspace_id=p_workspace and workpiece_id=p_workpiece for update;
  select * into e from tongs.episodes where id=p_workpiece and workspace_id=p_workspace for share;
  if r.id is null or e.id is null or r.status is distinct from 'active' or e.active_revision_id is distinct from r.id or e.canonical_recording_id is distinct from r.canonical_recording_id then
    raise exception 'cleanup_review_identity_conflict' using errcode='PT409'; end if;
  select * into c from tongs.canonical_recordings where id=r.canonical_recording_id and workpiece_id=p_workpiece and workspace_id=p_workspace for share;
  if c.id is null or c.media_id is null or r.revision_transcript_path is null then raise exception 'cleanup_review_basis_unavailable' using errcode='PT409'; end if;
  perform 1 from tongs.workpiece_files where workpiece_id=p_workpiece and path in(r.revision_transcript_path,c.media_path,r.history_path) order by path for share;
  select * into t from tongs.workpiece_files where workpiece_id=p_workpiece and path=r.revision_transcript_path;
  select * into m from tongs.workpiece_files where workpiece_id=p_workpiece and path=c.media_path;
  select * into h from tongs.workpiece_files where workpiece_id=p_workpiece and path=r.history_path;
  if t.workpiece_id is null or m.workpiece_id is null or t.hash_value is null or m.hash_value is null or t.bytes is null or m.bytes is null
    or t.storage_key is null or m.storage_key is null or t.updated_at is null or m.updated_at is null
    or lower(t.hash_value)!~'^[0-9a-f]{64}$' or lower(m.hash_value)!~'^[0-9a-f]{64}$'
    or t.hash_algo is distinct from 'sha256' or m.hash_algo is distinct from 'sha256' or t.content_type is distinct from 'application/json' or t.bytes<=0 or t.bytes>2097152 or m.bytes<=0
    or t.storage_bucket is distinct from 'forge-workpieces' or m.storage_bucket is distinct from 'forge-workpieces'
    or (r.history_path is not null and h.workpiece_id is null) then raise exception 'cleanup_review_evidence_unavailable' using errcode='PT409'; end if;
  return jsonb_build_object('workspace_id',p_workspace,'workpiece_id',p_workpiece,'canonical_recording_id',c.id,'recording_revision_id',r.id,
    'media_id',c.media_id,'revision_updated_at',r.updated_at::text,'media_path',c.media_path,'history_path',r.history_path,
    'transcript',to_jsonb(t),'media',to_jsonb(m),'history',case when h.workpiece_id is null then null else to_jsonb(h) end);
end $$;

alter function tongs.read_cleanup_review_basis(uuid,uuid,uuid,uuid,boolean) owner to postgres;
revoke all on function tongs.read_cleanup_review_basis(uuid,uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function tongs.read_cleanup_review_basis(uuid,uuid,uuid,uuid,boolean) to service_role;

commit;
