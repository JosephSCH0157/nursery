-- pnpm fixture IDs are supplied only by the isolated test.
do $$
declare
 w uuid:='{workspace}'; e uuid:='{episode}'; a uuid:='{approval}'; u uuid:='{actor}';
 p uuid:=gen_random_uuid(); o uuid:=gen_random_uuid(); r uuid:=gen_random_uuid();
begin
 insert into tongs.broll_plan_revisions(id,workspace_id,workpiece_id,revision,script_approval_id,script_approval_revision,script_content_hash,source_context_contract_version,content_hash,immutable_revision_hash,created_by)
 values(p,w,e,1,a,1,repeat('1',64),'fixture',repeat('4',64),repeat('5',64),u);
 insert into tongs.broll_beat_revisions(id,workspace_id,workpiece_id,beat_id,revision,source_plan_revision_id,source_plan_revision,script_approval_id,script_approval_revision,context_focus,canonical_anchor_assessment,narrative_purpose,placement_hint,duration_target_ms,shot_type,motion_intent,mood_pacing,asset_category,content_hash,immutable_revision_hash,created_by)
 values(r,w,e,o,1,p,1,a,1,'map','{}','Explain','At the phrase',18000,'wide','pan','slow','video',repeat('6',64),repeat('7',64),u);
 insert into tongs.broll_plan_beat_membership values(p,w,e,1,1,o,r,1);
 insert into tongs.broll_plan_sequences(workspace_id,workpiece_id,current_plan_revision_id,current_plan_revision) values(w,e,p,1);
 p:=gen_random_uuid();o:=gen_random_uuid();r:=gen_random_uuid();
 insert into tongs.reference_visual_plan_revisions(id,workspace_id,workpiece_id,revision,script_approval_id,script_approval_revision,script_content_hash,contract_version,content_hash,immutable_revision_hash,created_by)
 values(p,w,e,1,a,1,repeat('1',64),'fixture',repeat('4',64),repeat('5',64),u);
 insert into tongs.reference_visual_opportunity_revisions(id,opportunity_id,workspace_id,workpiece_id,revision,source_plan_revision_id,source_plan_revision,script_approval_id,script_approval_revision,source_status,visual_subtype,context_focus,editorial_reason,desired_material,placement_hint,duration_target_ms,content_hash,immutable_revision_hash,created_by)
 values(r,o,w,e,1,p,1,a,1,'unresolved','archival_still','photo','Illustrate','Licensed still','At the phrase',3000,repeat('6',64),repeat('7',64),u);
 insert into tongs.reference_visual_plan_membership values(p,w,e,1,0,o,r,1);
 insert into tongs.reference_visual_plan_sequences values(w,e,p,1,now());
 p:=gen_random_uuid();o:=gen_random_uuid();r:=gen_random_uuid();
 insert into tongs.reference_clip_plan_revisions(id,workspace_id,workpiece_id,revision,script_approval_id,script_approval_revision,script_content_hash,contract_version,content_hash,immutable_revision_hash,created_by)
 values(p,w,e,1,a,1,repeat('1',64),'fixture',repeat('4',64),repeat('5',64),u);
 insert into tongs.reference_clip_opportunity_revisions(id,opportunity_id,workspace_id,workpiece_id,revision,source_plan_revision_id,source_plan_revision,script_approval_id,script_approval_revision,source_status,context_focus,narrative_purpose,placement_hint,duration_target_ms,content_hash,immutable_revision_hash,created_by)
 values(r,o,w,e,1,p,1,a,1,'unresolved','photo','Illustrate','At the phrase',12000,repeat('6',64),repeat('7',64),u);
 insert into tongs.reference_clip_plan_membership values(p,w,e,1,1,o,r,1);
 insert into tongs.reference_clip_plan_sequences(workspace_id,workpiece_id,current_plan_revision_id,current_plan_revision) values(w,e,p,1);
end $$;
