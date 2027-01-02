begin;

-- Group approval changes editorial intent only. It never changes child plans or creates an order.
create table tongs.visual_group_decisions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  workpiece_id uuid not null,
  script_approval_id uuid not null references tongs.script_approval_revisions(id) on delete cascade,
  basis jsonb not null check (jsonb_typeof(basis)='array' and jsonb_array_length(basis)=2),
  state text not null check (state in ('approved','declined')),
  previous_id uuid references tongs.visual_group_decisions(id),
  actor_id uuid not null,
  operation_id uuid not null unique,
  created_at timestamptz not null default clock_timestamp()
);
alter table tongs.visual_group_decisions owner to postgres;
create index visual_group_decisions_scope on tongs.visual_group_decisions(workspace_id,workpiece_id,script_approval_id);
create unique index visual_group_decisions_successor on tongs.visual_group_decisions(previous_id) where previous_id is not null;
alter table tongs.visual_group_decisions enable row level security;
revoke all on tongs.visual_group_decisions from public,anon,authenticated,service_role;
grant select on tongs.visual_group_decisions to authenticated;
create policy visual_groups_read on tongs.visual_group_decisions for select to authenticated
 using (tongs.has_workspace_role(workspace_id,'viewer'));
create policy forge_account_admission_required_v1 on tongs.visual_group_decisions as restrictive for all to authenticated
 using (tongs.current_request_is_admitted()) with check (tongs.current_request_is_admitted());

create function tongs.visual_group_context(p_workspace_id uuid,p_workpiece_id uuid)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,tongs as $$
declare a tongs.script_approval_revisions%rowtype; candidates jsonb; decisions jsonb;
begin
  if auth.uid() is null or tongs.current_request_is_admitted() is not true or
     tongs.has_workspace_role(p_workspace_id,'viewer') is not true or not exists
     (select 1 from tongs.episodes where workspace_id=p_workspace_id and id=p_workpiece_id)
  then raise exception 'Visual plan access denied' using errcode='42501'; end if;
  select r.* into a from tongs.workpiece_script_approval_sequences s
    join tongs.script_approval_revisions r on r.id=s.current_approval_id
    where s.workspace_id=p_workspace_id and s.workpiece_id=p_workpiece_id
      and r.workspace_id=s.workspace_id and r.workpiece_id=s.workpiece_id;
  if not found then return jsonb_build_object('items','[]'::jsonb,'decisions','[]'::jsonb); end if;
  with members(kind,item,plan,revision,focus,estimate) as (
    select 'image',e->>'id',r.id,e->>'id',coalesce(e#>>'{script_anchor,span_text}',e->>'anchor'),null::integer
      from tongs.workpiece_image_map_sequences s join tongs.image_map_revisions r on r.id=s.current_revision_id
      cross join lateral jsonb_array_elements(r.document_json->'entries') e
      where s.workspace_id=p_workspace_id and s.workpiece_id=p_workpiece_id and r.workspace_id=s.workspace_id and r.workpiece_id=s.workpiece_id and r.source_script_approval_id=a.id
        and r.provenance_state='current' and r.source_script_content_hash=a.script_content_hash
        and r.source_script_approval_revision=a.approval_revision
    union all
    select 'broll',r.beat_id::text,s.current_plan_revision_id,r.id::text,r.context_focus,r.duration_target_ms
      from tongs.broll_plan_sequences s
      join tongs.broll_plan_revisions p on p.id=s.current_plan_revision_id and p.workspace_id=s.workspace_id and p.workpiece_id=s.workpiece_id
      join tongs.broll_plan_beat_membership m on m.plan_revision_id=s.current_plan_revision_id
      join tongs.broll_beat_revisions r on r.id=m.beat_revision_id and r.beat_id=m.beat_id
      where s.workspace_id=p_workspace_id and s.workpiece_id=p_workpiece_id and p.script_approval_id=a.id
        and p.script_approval_revision=a.approval_revision and p.script_content_hash=a.script_content_hash
        and r.workspace_id=s.workspace_id and r.workpiece_id=s.workpiece_id
    union all
    select 'reference_clip',r.opportunity_id::text,s.current_plan_revision_id,r.id::text,r.context_focus,r.duration_target_ms
      from tongs.reference_clip_plan_sequences s
      join tongs.reference_clip_plan_revisions p on p.id=s.current_plan_revision_id and p.workspace_id=s.workspace_id and p.workpiece_id=s.workpiece_id
      join tongs.reference_clip_plan_membership m on m.plan_revision_id=s.current_plan_revision_id
      join tongs.reference_clip_opportunity_revisions r on r.id=m.opportunity_revision_id and r.opportunity_id=m.opportunity_id
      where s.workspace_id=p_workspace_id and s.workpiece_id=p_workpiece_id and p.script_approval_id=a.id
        and p.script_approval_revision=a.approval_revision and p.script_content_hash=a.script_content_hash
        and r.workspace_id=s.workspace_id and r.workpiece_id=s.workpiece_id
    union all
    select 'reference_visual',r.opportunity_id::text,s.current_plan_revision_id,r.id::text,r.context_focus,r.duration_target_ms
      from tongs.reference_visual_plan_sequences s
      join tongs.reference_visual_plan_revisions p on p.id=s.current_plan_revision_id and p.workspace_id=s.workspace_id and p.workpiece_id=s.workpiece_id
      join tongs.reference_visual_plan_membership m on m.plan_revision_id=s.current_plan_revision_id
      join tongs.reference_visual_opportunity_revisions r on r.id=m.opportunity_revision_id and r.opportunity_id=m.opportunity_id
      where s.workspace_id=p_workspace_id and s.workpiece_id=p_workpiece_id and p.script_approval_id=a.id
        and p.script_approval_revision=a.approval_revision and p.script_content_hash=a.script_content_hash
        and r.workspace_id=s.workspace_id and r.workpiece_id=s.workpiece_id
  ), anchored as (
    select m.*,strpos(a.script_text,focus) as pos,d.id as disposition_revision from members m
    left join tongs.visual_opportunity_disposition_sequences s on s.workspace_id=p_workspace_id
      and s.workpiece_id=p_workpiece_id and s.child_kind=m.kind and s.opportunity_id=m.item
    left join tongs.visual_opportunity_disposition_revisions d on d.id=s.current_revision_id
    where length(btrim(focus))>0 and length(item)>0 and d.disposition is distinct from 'skipped'
  )
  select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'id',item,'plan',plan,'revision',revision,
    'start',pos-1,'end',pos-1+length(focus),'estimateMs',estimate,'script',a.id,'disposition',disposition_revision) order by pos,kind,item),'[]'::jsonb)
    into candidates from anchored where pos>0 and strpos(substr(a.script_text,pos+1),focus)=0;
  select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'basis',d.basis,'state',d.state)),'[]'::jsonb)
    into decisions from tongs.visual_group_decisions d where d.workspace_id=p_workspace_id and d.workpiece_id=p_workpiece_id
      and d.script_approval_id=a.id and candidates @> d.basis
      and not exists(select 1 from tongs.visual_group_decisions n where n.previous_id=d.id);
  return jsonb_build_object('items',candidates,'decisions',decisions,'editable',tongs.has_workspace_role(p_workspace_id,'editor'));
end $$;

create function tongs.decide_visual_group(p_workspace_id uuid,p_workpiece_id uuid,p_basis jsonb,
  p_expected uuid,p_decision text,p_operation uuid)
returns uuid language plpgsql security definer set search_path=pg_catalog,tongs as $$
declare ctx jsonb; existing tongs.visual_group_decisions%rowtype; current_id uuid; new_id uuid;
  caller uuid := auth.uid(); creator uuid;
begin
  if auth.uid() is null or tongs.current_request_is_admitted() is not true or
    tongs.has_workspace_role(p_workspace_id,'editor') is not true
  then raise exception 'Editor required' using errcode='42501'; end if;
  -- Context and predecessor must see the preceding writer after the wait.
  if current_setting('transaction_isolation') not in ('read committed','read uncommitted')
  then raise exception 'Fresh decision snapshot required' using errcode='40001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_workpiece_id::text,476));
  -- The advisory lock orders decisions only. Pin the actual authorization
  -- sources through commit, including non-key updates. Never infer authority
  -- from a missing membership or from the screen before the lock wait.
  begin
    perform 1 from tongs.account_admissions
      where user_id=caller and effective_state='admitted' for share nowait;
    if not found then raise exception 'Editor required' using errcode='42501'; end if;
    select created_by into creator from tongs.workspaces where id=p_workspace_id for share nowait;
    if not found then raise exception 'Editor required' using errcode='42501'; end if;
    if creator is distinct from caller then
      perform 1 from tongs.workspace_members
        where workspace_id=p_workspace_id and user_id=caller for share nowait;
      if not found then raise exception 'Editor required' using errcode='42501'; end if;
    end if;
    perform 1 from tongs.episodes where workspace_id=p_workspace_id and id=p_workpiece_id for share nowait;
    if not found then raise exception 'Visual plan access denied' using errcode='42501'; end if;
    -- Other editors may lock these pointers in different orders. Fail closed
    -- on contention instead of waiting while holding authority rows.
    perform 1 from tongs.workpiece_script_approval_sequences
      where workspace_id=p_workspace_id and workpiece_id=p_workpiece_id for share nowait;
    perform 1 from tongs.workpiece_image_map_sequences
      where workspace_id=p_workspace_id and workpiece_id=p_workpiece_id for share nowait;
    perform 1 from tongs.broll_plan_sequences
      where workspace_id=p_workspace_id and workpiece_id=p_workpiece_id for share nowait;
    perform 1 from tongs.reference_clip_plan_sequences
      where workspace_id=p_workspace_id and workpiece_id=p_workpiece_id for share nowait;
    perform 1 from tongs.reference_visual_plan_sequences
      where workspace_id=p_workspace_id and workpiece_id=p_workpiece_id for share nowait;
    perform 1 from tongs.visual_opportunity_disposition_sequences
      where workspace_id=p_workspace_id and workpiece_id=p_workpiece_id
      order by child_kind,opportunity_id for share nowait;
  exception when lock_not_available then
    raise exception 'Visual group busy' using errcode='40001';
  end;
  if tongs.current_request_is_admitted() is not true or
     tongs.has_workspace_role(p_workspace_id,'editor') is not true
  then raise exception 'Editor required' using errcode='42501'; end if;
  ctx:=tongs.visual_group_context(p_workspace_id,p_workpiece_id);
  select * into existing from tongs.visual_group_decisions where operation_id=p_operation;
  if found then
    if existing.workspace_id=p_workspace_id and existing.workpiece_id=p_workpiece_id and existing.actor_id=auth.uid()
      and existing.basis=p_basis and existing.state=p_decision and existing.previous_id is not distinct from p_expected
    then return existing.id; end if;
    raise exception 'Operation conflict' using errcode='23505';
  end if;
  if p_basis is null or jsonb_array_length(p_basis)<>2 or p_basis->0->>'id'=p_basis->1->>'id'
    or not exists(select 1 from jsonb_array_elements(ctx->'items') with ordinality x(v,i),
      jsonb_array_elements(ctx->'items') with ordinality y(v,i)
      where x.i<y.i and x.v=p_basis->0 and y.v=p_basis->1)
  then raise exception 'Stale visual group' using errcode='40001'; end if;
  select (d->>'id')::uuid into current_id from jsonb_array_elements(ctx->'decisions') d where d->'basis'=p_basis;
  if current_id is distinct from p_expected or (p_decision='approved' and exists (
    select 1 from jsonb_array_elements(ctx->'decisions') d where d->>'state'='approved' and d->'basis'<>p_basis
     and (d->'basis' @> jsonb_build_array(p_basis->0) or d->'basis' @> jsonb_build_array(p_basis->1))))
  then raise exception 'Visual group changed' using errcode='40001'; end if;
  insert into tongs.visual_group_decisions(workspace_id,workpiece_id,script_approval_id,basis,state,previous_id,actor_id,operation_id)
    values(p_workspace_id,p_workpiece_id,(p_basis->0->>'script')::uuid,p_basis,p_decision,p_expected,auth.uid(),p_operation)
    returning id into new_id;
  return new_id;
end $$;
alter function tongs.visual_group_context(uuid,uuid) owner to postgres;
alter function tongs.decide_visual_group(uuid,uuid,jsonb,uuid,text,uuid) owner to postgres;
revoke all on function tongs.visual_group_context(uuid,uuid),tongs.decide_visual_group(uuid,uuid,jsonb,uuid,text,uuid)
  from public,anon,authenticated,service_role;
grant execute on function tongs.visual_group_context(uuid,uuid),tongs.decide_visual_group(uuid,uuid,jsonb,uuid,text,uuid)
  to authenticated;
commit;
