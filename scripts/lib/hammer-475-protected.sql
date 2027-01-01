-- Preserve duplicate rows and table boundaries, independent of physical order.
with protected_rows as (
  select 'tongs.hammer_history_epoch_atomic_parent_evidence' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.hammer_history_epoch_atomic_parent_evidence t
  union all
  select 'tongs.hammer_history_epoch_head_transitions' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.hammer_history_epoch_head_transitions t
  union all
  select 'tongs.hammer_history_epoch_heads' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.hammer_history_epoch_heads t
  union all
  select 'tongs.hammer_history_epoch_transitions' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.hammer_history_epoch_transitions t
  union all
  select 'tongs.hammer_history_epochs' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.hammer_history_epochs t
  union all
  select 'tongs.henry_model_versions' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.henry_model_versions t
  union all
  select 'tongs.henry_model_decisions' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.henry_model_decisions t
  union all
  select 'tongs.recording_takes' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.recording_takes t
  union all
  select 'tongs.recording_capture_authorities' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.recording_capture_authorities t
  union all
  select 'tongs.workspace_grants' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.workspace_grants t
  union all
  select 'tongs.owner_cost_operation_links' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.owner_cost_operation_links t
  union all
  select 'tongs.supplier_expenses' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.supplier_expenses t
  union all
  select 'tongs.openai_supplier_expense_obligation_settlement_events' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.openai_supplier_expense_obligation_settlement_events t
  union all
  select 'tongs.openai_supplier_expense_reconciliation_adjustments' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.openai_supplier_expense_reconciliation_adjustments t
  union all
  select 'tongs.supplier_recovery_claims' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.supplier_recovery_claims t
  union all
  select 'tongs.supplier_recoveries' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.supplier_recoveries t
  union all
  select 'tongs.accounting_unmatched_provider_events' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.accounting_unmatched_provider_events t
  union all
  select 'tongs.legacy_credit_opening_balances' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.legacy_credit_opening_balances t
  union all
  select 'tongs.legacy_supplier_opening_commitments' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.legacy_supplier_opening_commitments t
  union all
  select 'tongs.ai_credits' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.ai_credits t
  union all
  select 'tongs.ai_credit_corrections' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.ai_credit_corrections t
  union all
  select 'tongs.ai_credit_purchases' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.ai_credit_purchases t
  union all
  select 'tongs.ai_credit_quotes' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.ai_credit_quotes t
  union all
  select 'tongs.ai_credit_quote_usage_components' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.ai_credit_quote_usage_components t
  union all
  select 'tongs.ai_credit_unfunded_expenses' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.ai_credit_unfunded_expenses t
  union all
  select 'tongs.ai_token_ledger' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.ai_token_ledger t
  union all
  select 'tongs.ai_usage_events' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.ai_usage_events t
  union all
  select 'tongs.ai_usage_ledger' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.ai_usage_ledger t
  union all
  select 'tongs.beta_credit_consumptions' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.beta_credit_consumptions t
  union all
  select 'tongs.beta_credit_grants' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.beta_credit_grants t
  union all
  select 'tongs.billing_customers' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.billing_customers t
  union all
  select 'tongs.billing_events' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.billing_events t
  union all
  select 'tongs.billing_one_time_purchases' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.billing_one_time_purchases t
  union all
  select 'tongs.customer_deposits' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.customer_deposits t
  union all
  select 'tongs.customer_deposit_consumptions' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.customer_deposit_consumptions t
  union all
  select 'tongs.customer_deposit_processor_fees' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.customer_deposit_processor_fees t
  union all
  select 'tongs.customer_deposit_refunds' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.customer_deposit_refunds t
  union all
  select 'tongs.customer_product_availability_revisions' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.customer_product_availability_revisions t
  union all
  select 'tongs.customer_subscription_allowance_terms' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.customer_subscription_allowance_terms t
  union all
  select 'tongs.plan_credit_grants' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.plan_credit_grants t
  union all
  select 'tongs.financial_runtime_environment_revisions' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.financial_runtime_environment_revisions t
  union all
  select 'tongs.financial_environment_configuration_revisions' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.financial_environment_configuration_revisions t
  union all
  select 'tongs.openai_text_operation_cost_allocations' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.openai_text_operation_cost_allocations t
  union all
  select 'tongs.openai_text_test_certification_reservations' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.openai_text_test_certification_reservations t
  union all
  select 'tongs.openai_text_test_certification_reservation_events' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.openai_text_test_certification_reservation_events t
  union all
  select 'tongs.openai_text_test_certification_settlements' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.openai_text_test_certification_settlements t
  union all
  select 'tongs.openai_text_test_certification_operations' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.openai_text_test_certification_operations t
  union all
  select 'tongs.openai_text_test_certification_expenses' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.openai_text_test_certification_expenses t
  union all
  select 'tongs.openai_text_usage_evidence' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.openai_text_usage_evidence t
  union all
  select 'tongs.test_funding_reservations' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.test_funding_reservations t
  union all
  select 'tongs.test_funding_reservation_events' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.test_funding_reservation_events t
  union all
  select 'tongs.test_paid_execution_settlements' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.test_paid_execution_settlements t
  union all
  select 'tongs.henry_terms' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.henry_terms t
  union all
  select 'tongs.owner_operating_budget_consumptions' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.owner_operating_budget_consumptions t
  union all
  select 'tongs.owner_operating_budget_discrepancies' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.owner_operating_budget_discrepancies t
  union all
  select 'tongs.owner_operating_budget_reconciliation_adjustments' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.owner_operating_budget_reconciliation_adjustments t
  union all
  select 'tongs.ai_credit_reservation_events' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.ai_credit_reservation_events t
  union all
  select 'tongs.recording_sessions' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.recording_sessions t
  union all
  select 'tongs.recording_session_items' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.recording_session_items t
  union all
  select 'tongs.recording_session_episodes' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.recording_session_episodes t
  union all
  select 'tongs.recording_workpiece_creation_requests' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.recording_workpiece_creation_requests t
  union all
  select 'tongs.recording_media_verification_receipts' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.recording_media_verification_receipts t
  union all
  select 'tongs.anvil_recording_keep_requests' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.anvil_recording_keep_requests t
  union all
  select 'tongs.anvil_recording_discard_requests' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.anvil_recording_discard_requests t
  union all
  select 'tongs.anvil_capture_authorities' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.anvil_capture_authorities t
  union all
  select 'tongs.anvil_capture_executions' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.anvil_capture_executions t
  union all
  select 'tongs.hammer_recording_import_requests' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.hammer_recording_import_requests t
  union all
  select 'tongs.platform_operators' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.platform_operators t
  union all
  select 'tongs.account_admission_events' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.account_admission_events t
  union all
  select 'tongs.account_authority_classification_events' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.account_authority_classification_events t
  union all
  select 'tongs.canonical_recordings' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.canonical_recordings t
  union all
  select 'tongs.recording_revisions' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.recording_revisions t
  union all
  select 'tongs.episodes' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.episodes t
  union all
  select 'tongs.hammer_workpiece_state' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.hammer_workpiece_state t
  union all
  select 'tongs.hammer_take_adoption_receipts' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.hammer_take_adoption_receipts t
  union all
  select 'tongs.owner_operating_budgets' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.owner_operating_budgets t
  union all
  select 'tongs.owner_operating_budget_revisions' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.owner_operating_budget_revisions t
  union all
  select 'tongs.owner_cost_operations' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.owner_cost_operations t
  union all
  select 'tongs.owner_cost_provider_attempts' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.owner_cost_provider_attempts t
  union all
  select 'tongs.owner_cost_attempt_events' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.owner_cost_attempt_events t
  union all
  select 'tongs.owner_cost_valuations' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.owner_cost_valuations t
  union all
  select 'tongs.account_balances' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.account_balances t
  union all
  select 'tongs.accounting_journal_entries' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.accounting_journal_entries t
  union all
  select 'tongs.accounting_journal_events' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.accounting_journal_events t
  union all
  select 'tongs.ai_credit_ledger' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.ai_credit_ledger t
  union all
  select 'tongs.ai_credit_reservations' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.ai_credit_reservations t
  union all
  select 'tongs.funding_reservations' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.funding_reservations t
  union all
  select 'tongs.aggregate_exposure_opening_commitments' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.aggregate_exposure_opening_commitments t
  union all
  select 'tongs.account_authority_classifications' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.account_authority_classifications t
  union all
  select 'tongs.account_admissions' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.account_admissions t
  union all
  select 'tongs.billing_subscriptions' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.billing_subscriptions t
  union all
  select 'tongs.funding_reservation_events' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.funding_reservation_events t
  union all
  select 'tongs.workpiece_files' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.workpiece_files t
  union all
  select 'tongs.hammer_parked_revisions' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.hammer_parked_revisions t
  union all
  select 'tongs.workspaces' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.workspaces t
  union all
  select 'tongs.workspace_members' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.workspace_members t
  union all
  select 'tongs.subscription_cycle_receipts' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.subscription_cycle_receipts t
  union all
  select 'tongs.subscription_cycle_adjustments' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.subscription_cycle_adjustments t
  union all
  select 'tongs.subscription_service_periods' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.subscription_service_periods t
  union all
  select 'tongs.subscription_refresh_commits' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.subscription_refresh_commits t
  union all
  select 'tongs.anvil_recording_completion_requests' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.anvil_recording_completion_requests t
  union all
  select 'tongs.platform_owner_budget_scopes' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.platform_owner_budget_scopes t
  union all
  select 'tongs.hammer_transcription_operations' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.hammer_transcription_operations t
  union all
  select 'tongs.paid_execution_control_revisions' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.paid_execution_control_revisions t
  union all
  select 'tongs.scripts' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.scripts t
  union all
  select 'tongs.anvil_terms' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.anvil_terms t
  union all
  select 'tongs.anvil_sponsors' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.anvil_sponsors t
  union all
  select 'tongs.anvil_periods' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.anvil_periods t
  union all
  select 'tongs.anvil_holds' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.anvil_holds t
  union all
  select 'tongs.anvil_notices' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.anvil_notices t
  union all
  select 'tongs.anvil_capacity' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.anvil_capacity t
  union all
  select 'tongs.anvil_sessions' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.anvil_sessions t
  union all
  select 'tongs.anvil_reporting_boundaries' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.anvil_reporting_boundaries t
  union all
  select 'tongs.anvil_observations' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.anvil_observations t
  union all
  select 'tongs.henry_events' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.henry_events t
  union all
  select 'tongs.henry_user_preferences' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.henry_user_preferences t
  union all
  select 'tongs.henry_message_state' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from tongs.henry_message_state t
  union all
  select 'storage.objects' as relation, encode(sha256(convert_to(to_jsonb(t)::text,'UTF8')),'hex') as digest from storage.objects t
)
select encode(sha256(convert_to(coalesce(string_agg(relation||':'||digest,chr(10)
  order by relation collate "C",digest collate "C"),''),'UTF8')),'hex') as protected from protected_rows;
