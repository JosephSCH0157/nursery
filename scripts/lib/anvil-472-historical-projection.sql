-- Model only the verified historical function encoding and active admission policies.
-- Used offline on the canonical B1 projection, never applied as DDL.
, active_items(v) as (
 select case when v->>0='fn' and v->>1='has_workspace_role'
   and v->>2='p_workspace_id uuid, p_roles text[]'
   then jsonb_set(v,'{9}',to_jsonb(replace(v->>9,p.prosrc,replace(p.prosrc,chr(10),chr(13)||chr(10)))))
   else v end from items cross join pg_proc p
   where p.oid='tongs.has_workspace_role(uuid,text[])'::regprocedure
 union all select jsonb_build_object('schemaname','tongs','tablename',name,
   'policyname','forge_account_admission_required_v1','permissive','RESTRICTIVE',
   'roles',array['authenticated'],'cmd','ALL','qual','tongs.current_request_is_admitted()',
   'with_check','tongs.current_request_is_admitted()')
 from unnest(array['workspace_members','hammer_workpiece_state','scripts','anvil_recording_keep_requests','hammer_audio_render_operations','workpiece_files','canonical_recordings','anvil_recording_completion_requests','quench_release_operation_receipts','anvil_recording_discard_requests','hammer_video_render_operations','workspaces','anvil_capture_executions','episodes','hammer_transcription_operations']) names(name)
)
select encode(sha256(convert_to(string_agg(v::text,chr(10) order by v::text collate "C"),'UTF8')),'hex') as surface from active_items
