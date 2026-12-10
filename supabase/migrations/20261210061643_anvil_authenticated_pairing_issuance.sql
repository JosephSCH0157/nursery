-- Authenticated, admitted issuance only; old service-side direct insertion is
-- denied so the legacy anonymous handler cannot bypass quotas after rollout.
begin;
alter table public.display_pair_sessions enable row level security;
revoke all on table public.display_pair_sessions from public,anon,authenticated,service_role;
do $$ declare columns text; begin
  select string_agg(quote_ident(attname),',') into columns from pg_attribute
    where attrelid='public.display_pair_sessions'::regclass and attnum>0 and not attisdropped;
  execute format('revoke select(%1$s),insert(%1$s),update(%1$s),references(%1$s) on table public.display_pair_sessions from public,anon,authenticated,service_role',columns);
end $$;
grant select,update on table public.display_pair_sessions to service_role;
create index display_pair_sessions_creator_created_idx on public.display_pair_sessions(created_by,created_at);
create index display_pair_sessions_created_idx on public.display_pair_sessions(created_at);

create function tongs.issue_anvil_display_pair_session(p_user_id uuid,p_token text,p_ttl_minutes integer,p_metadata jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,tongs as $$
declare v_expires timestamptz; v_count integer;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'Forbidden' using errcode='42501'; end if;
  if p_user_id is null or p_token is null or p_token!~'^[A-Za-z0-9_-]{43}$' or p_ttl_minutes is null or p_ttl_minutes<1 or p_ttl_minutes>10
    or p_metadata is null or jsonb_typeof(p_metadata)<>'object' or octet_length(p_metadata::text)>2048 then
    return jsonb_build_object('disposition','denied','code','invalid_pairing_request');
  end if;
  if tongs.is_account_admitted(p_user_id) is not true then return jsonb_build_object('disposition','denied','code','account_not_admitted'); end if;
  perform pg_advisory_xact_lock(hashtextextended('anvil.display-pair.issuance',0));
  select count(*) into v_count from (select 1 from public.display_pair_sessions where created_by=p_user_id and expires_at>now() limit 5) limited;
  if v_count>=5 then return jsonb_build_object('disposition','denied','code','pairing_rate_limited'); end if;
  select count(*) into v_count from (select 1 from public.display_pair_sessions where created_by=p_user_id and created_at>=now()-interval '1 hour' limit 20) limited;
  if v_count>=20 then return jsonb_build_object('disposition','denied','code','pairing_rate_limited'); end if;
  select count(*) into v_count from (select 1 from public.display_pair_sessions where expires_at>now() limit 200) limited;
  if v_count>=200 then return jsonb_build_object('disposition','denied','code','pairing_rate_limited'); end if;
  select count(*) into v_count from (select 1 from public.display_pair_sessions where created_at>=now()-interval '1 hour' limit 1000) limited;
  if v_count>=1000 then return jsonb_build_object('disposition','denied','code','pairing_rate_limited'); end if;
  v_expires:=now()+make_interval(mins=>p_ttl_minutes);
  insert into public.display_pair_sessions(token,expires_at,created_by,metadata) values(p_token,v_expires,p_user_id,p_metadata);
  return jsonb_build_object('disposition','issued','expires_at',v_expires);
end; $$;
alter function tongs.issue_anvil_display_pair_session(uuid,text,integer,jsonb) owner to postgres;
revoke all on function tongs.issue_anvil_display_pair_session(uuid,text,integer,jsonb) from public,anon,authenticated;
grant execute on function tongs.issue_anvil_display_pair_session(uuid,text,integer,jsonb) to service_role;
commit;
