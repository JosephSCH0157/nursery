begin;
-- Preserve the public checked helper contract, including internal definer calls.
create or replace function tongs.brand_revision_is_bindable(p_workspace_id uuid,p_profile_id uuid,p_revision_id uuid)
returns boolean language plpgsql stable security definer set search_path=pg_catalog as $$
begin
 if coalesce(auth.role(),'')='service_role' then
  perform tongs._require_pricing_service_role();
 else
  perform tongs.assert_workspace_role(p_workspace_id,'viewer');
 end if;
 return exists(select 1 from tongs.brand_profile_revisions r join tongs.brand_profiles p on p.id=r.profile_id and p.workspace_id=r.workspace_id
  where tongs._brand_video_references_valid(r.rules_json,r.workspace_id) and r.id=p_revision_id and r.workspace_id=p_workspace_id and r.profile_id=p_profile_id and p.archived_at is null
   and r.state='committed' and r.eligible_for_new_use and r.verified_at is not null and r.content_hash=tongs.brand_rules_hash(r.rules_json)
   and cardinality(tongs.brand_rule_errors(r.rules_json))=0 and coalesce((r.validation_json->>'valid')::boolean,false)
   and not exists(select 1 from jsonb_each_text(coalesce(r.rules_json->'asset_revision_ids','{}'::jsonb)) x
    left join tongs.brand_asset_revisions ar on ar.id=x.value::uuid where ar.id is null or ar.workspace_id<>p_workspace_id or ar.state<>'ready'));
end$$;
alter function tongs.brand_revision_is_bindable(uuid,uuid,uuid) owner to postgres;
revoke all on function tongs.brand_revision_is_bindable(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function tongs.brand_revision_is_bindable(uuid,uuid,uuid) to authenticated,service_role;

-- Guest signalling uses the existing public guest RPC endpoint, with a distinct
-- argument signature. Every exchange is checked; no public channel is authority.
create table tongs.bellows_guest_connections(
 token_hash text primary key, id uuid not null unique default gen_random_uuid(),
 session_id text not null references tongs.bellows_sessions(id) on delete cascade,
 join_link_id uuid not null references tongs.bellows_session_join_links(id) on delete cascade,
 role_code text not null check(role_code in('S1','S2','G1','G2')),
 expires_at timestamptz not null, presence_json jsonb, last_seen_at timestamptz,
 created_at timestamptz not null default now()
);
create index bellows_guest_connections_presence_idx on tongs.bellows_guest_connections(session_id,last_seen_at);
create table tongs.bellows_host_presence(
 session_id text primary key references tongs.bellows_sessions(id) on delete cascade,
 presence_json jsonb,signal_json jsonb,last_seen_at timestamptz not null default now()
);
alter table tongs.bellows_guest_connections owner to postgres;
alter table tongs.bellows_host_presence owner to postgres;
alter table tongs.bellows_guest_connections enable row level security;
alter table tongs.bellows_host_presence enable row level security;
revoke all on tongs.bellows_guest_connections,tongs.bellows_host_presence from public,anon,authenticated,service_role;

create function tongs.resolve_bellows_join_link(p_session_id text,p_connection_token text,p_presence jsonb,p_action text,p_host_signal jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare s tongs.bellows_sessions; c tongs.bellows_guest_connections; link tongs.bellows_session_join_links;
 resolved jsonb; secret text; presence jsonb; signal jsonb; presences jsonb; host boolean:=false; key text; role_code text;
begin
 if length(coalesce(p_connection_token,''))>256 or octet_length(coalesce(p_presence,'{}')::text)>4096
  or octet_length(coalesce(p_host_signal,'{}')::text)>4096 then raise exception 'bellows_connection_input_invalid' using errcode='22023';end if;
 select * into s from tongs.bellows_sessions where id=p_session_id;
 if not found then raise exception 'bellows_connection_denied' using errcode='42501';end if;
 if p_action='join' then
  select to_jsonb(r) into resolved from tongs.resolve_bellows_join_link(p_session_id,p_connection_token) r;
  if resolved is null then raise exception 'bellows_connection_denied' using errcode='42501';end if;
  secret:=encode(extensions.gen_random_bytes(32),'hex');
  insert into tongs.bellows_guest_connections(token_hash,session_id,join_link_id,role_code,expires_at)
   values(tongs.hash_bellows_join_link_token(secret),s.id,(resolved->>'join_link_id')::uuid,resolved->>'role_code',(resolved->>'expires_at')::timestamptz) returning * into c;
 elsif p_action='guest' then
  select * into c from tongs.bellows_guest_connections where token_hash=tongs.hash_bellows_join_link_token(p_connection_token)
   and session_id=s.id and expires_at>clock_timestamp() for update;
  if not found then raise exception 'bellows_connection_denied' using errcode='42501';end if;
 elsif p_action='host' then
  if not tongs.bellows_actor_is_host(s.id) then raise exception 'bellows_host_authority_required' using errcode='42501';end if;
  -- The public guest endpoint exception must not become a host admission bypass.
  if current_setting('forge.account_admission_enforcement',true)='on' and not exists(
   select 1 from tongs.account_admissions a where a.user_id=auth.uid() and a.effective_state='admitted') then
   raise exception 'account admission required' using errcode='42501';end if;
  host:=true;
 else raise exception 'bellows_connection_action_invalid' using errcode='22023';end if;
 if not host then
  select * into link from tongs.bellows_session_join_links where id=c.join_link_id and session_id=s.id
   and revoked_at is null and expires_at>clock_timestamp() for share;
  if not found then raise exception 'bellows_connection_denied' using errcode='42501';end if;
  key:='guest-'||c.id::text;role_code:=c.role_code;
  resolved:=jsonb_build_object('join_link_id',link.id,'session_id',s.id,'workspace_id',s.workspace_id,'role_code',link.role_code,
   'title',s.title,'host_user_id',s.host_user_id,'lifecycle_state',s.lifecycle_state,'expires_at',link.expires_at,
   'max_uses',link.max_uses,'use_count',link.use_count,'last_used_at',link.last_used_at,'resolved_at',clock_timestamp());
 else
  key:=coalesce(s.acting_host_participant_id,s.host_participant_id,s.host_user_id);
  role_code:=case when s.acting_host_participant_id=s.host_participant_id then 'S1' else 'S2' end;
 end if;
 if p_presence is not null then
  if jsonb_typeof(p_presence)<>'object' or p_presence->'readiness' is null
   or coalesce(p_presence->'readiness'->>'microphone','') not in('unknown','pending','ready','blocked')
   or coalesce(p_presence->'readiness'->>'camera','') not in('unknown','pending','ready','blocked')
   or coalesce(p_presence->'readiness'->>'overall','') not in('unknown','pending','ready','blocked')
   or coalesce(p_presence->>'audioActivity','') not in('unknown','silent','active')
   or jsonb_typeof(p_presence->'audioLevelPct') is distinct from 'number'
   or (p_presence->>'audioLevelPct')::numeric not between 0 and 100
   or jsonb_typeof(p_presence->'hasPreview') is distinct from 'boolean' then
   raise exception 'bellows_presence_invalid' using errcode='22023';end if;
  presence:=jsonb_build_object('presenceKey',key,'participantKind',case when host then 'host' else 'guest' end,
   'displayName',left(coalesce(p_presence->>'displayName','Participant'),120),'roleCode',role_code,'sessionId',s.id,
   'joinState',case when host then 'approved' else 'pending' end,'presenceState','connected',
   'readiness',jsonb_build_object('microphone',p_presence->'readiness'->>'microphone','camera',p_presence->'readiness'->>'camera','overall',p_presence->'readiness'->>'overall'),
   'joinedAt',case when host then clock_timestamp() else c.created_at end,'updatedAt',clock_timestamp(),
   'audioLevelPct',(p_presence->>'audioLevelPct')::numeric,'audioActivity',p_presence->>'audioActivity','hasPreview',(p_presence->>'hasPreview')::boolean,
   'source',case when host then 'bellows_operator_surface' else 'bellows_join_route' end,'joinLinkId',case when host then null else c.join_link_id end);
  if host then
   insert into tongs.bellows_host_presence(session_id,presence_json,last_seen_at) values(s.id,presence,clock_timestamp())
    on conflict(session_id) do update set presence_json=excluded.presence_json,last_seen_at=excluded.last_seen_at;
  else update tongs.bellows_guest_connections set presence_json=presence,last_seen_at=clock_timestamp() where id=c.id;end if;
 end if;
 if p_host_signal is not null then
  if not host then raise exception 'bellows_host_authority_required' using errcode='42501';end if;
  if coalesce(p_host_signal->>'kind','') not in('waiting_room','admitted','preflight','ready_to_start','countdown','sync_initializing','recording','finalizing','closed') then raise exception 'bellows_signal_invalid' using errcode='22023';end if;
  signal:=p_host_signal||jsonb_build_object('sessionId',s.id,'lifecycle',s.lifecycle_state,'source','bellows_operator_surface',
   'hostParticipantId',s.acting_host_participant_id,'sentAt',clock_timestamp());
  insert into tongs.bellows_host_presence(session_id,signal_json,last_seen_at) values(s.id,signal,clock_timestamp())
   on conflict(session_id) do update set signal_json=excluded.signal_json,last_seen_at=excluded.last_seen_at;
 end if;
 select signal_json||jsonb_build_object('lifecycle',s.lifecycle_state) into signal from tongs.bellows_host_presence
  where session_id=s.id and last_seen_at>clock_timestamp()-interval '15 seconds';
 if s.lifecycle_state in('sealed','incomplete_capture','failed_capture','archived') then
  signal:=jsonb_build_object('kind','closed','sessionId',s.id,'lifecycle',s.lifecycle_state,'headline','Session closed',
   'detail','The host has closed this session.','sentAt',clock_timestamp(),'source','bellows_operator_surface',
   'hostParticipantId',s.acting_host_participant_id,'hostDisplayName','Host');
 end if;
 select coalesce(jsonb_object_agg(k,jsonb_build_array(v)),'{}') into presences from (
  select 'guest-'||g.id::text k,g.presence_json v from tongs.bellows_guest_connections g
   join tongs.bellows_session_join_links l on l.id=g.join_link_id
   where g.session_id=s.id and g.last_seen_at>clock_timestamp()-interval '15 seconds' and g.expires_at>clock_timestamp()
    and l.expires_at>clock_timestamp() and l.revoked_at is null and g.presence_json is not null
  union all select 'host',h.presence_json from tongs.bellows_host_presence h
   where h.session_id=s.id and h.last_seen_at>clock_timestamp()-interval '15 seconds' and h.presence_json is not null
  limit 100
 ) active;
 return jsonb_build_object('resolved',resolved,'connection_token',secret,'presence_key',key,'presences',presences,'host_signal',signal);
end$$;
alter function tongs.resolve_bellows_join_link(text,text,jsonb,text,jsonb) owner to postgres;
revoke all on function tongs.resolve_bellows_join_link(text,text,jsonb,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function tongs.resolve_bellows_join_link(text,text,jsonb,text,jsonb) to anon,authenticated,service_role;
notify pgrst,'reload schema';
commit;
