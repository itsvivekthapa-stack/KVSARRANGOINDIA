// Phase 6 — Typed shim over api_read views. Generated types cover only public.
import { supabase } from "@/integrations/supabase/client";

export const apiRead = () => (supabase as any).schema("api_read");

export interface MeRow {
  person_id: string | null;
  tenant_id: string | null;
  session_id: string | null;
  orgunit_scope: string[] | null;
  role_keys: string[] | null;
  identity_status: string | null;
}

export interface SessionRow {
  session_id: string;
  tenant_id: string;
  orgunit_id: string;
  code: string;
  state: "draft" | "active" | "closing" | "archived";
  calendar_kind?: string | null;
  starts_on?: string | null;
  ends_on?: string | null;
  activated_at?: string | null;
  closing_started_at?: string | null;
}

export interface ArrangementRow {
  arrangement_id: string;
  tenant_id: string;
  orgunit_id: string;
  session_id: string;
  arrangement_date: string;
  title: string;
  status: string;
  file_url: string | null;
  file_type: string | null;
  published_at: string | null;
  superseded_at: string | null;
  run_id: string | null;
}

export interface DraftRow {
  arrangement_id: string;
  arrangement_date: string;
  title: string;
  status: string;
  edit_count: number;
  scheduled_publish_at: string | null;
  updated_at: string;
}

export interface ArrangementRunRow {
  run_id: string;
  session_id: string;
  arrangement_date: string;
  day_label: string;
  period_count: number;
  engine_version: string;
  seed: string;
  status: string;
  diagnostics: any;
  created_at: string;
}

export interface NotificationRow {
  id: string;
  kind: string;
  subject: string;
  body_md: string | null;
  payload?: any;
  channel: string;
  state: "queued" | "sent" | "read" | "failed";
  created_at: string;
  read_at: string | null;
}

export interface SessionHealthRow {
  session_id: string;
  check_name: string;
  passed: boolean;
  detail: string | null;
}

export interface IngestionBatchRow {
  batch_id: string;
  session_id: string;
  batch_state: string;
  adapter_outcome: string | null;
  candidates_total: number;
  candidates_new: number;
  candidates_validated: number;
  candidates_invalid: number;
  candidates_accepted: number;
  candidates_rejected: number;
  candidates_promoted: number;
  findings_errors: number;
  findings_warnings: number;
  findings_info: number;
}

export interface CandidateRow {
  candidate_id: string;
  candidate_type: string;
  candidate_schema_version: string;
  external_key: string | null;
  confidence: number | null;
  state: string;
  created_at: string;
  updated_at: string;
}

export interface FindingRow {
  finding_id: string;
  candidate_id: string;
  batch_id: string;
  severity: "error" | "warning" | "info";
  rule_key: string;
  detail: any;
  created_at: string;
}

export interface ExportRow {
  id: string;
  run_id: string;
  arrangement_id: string;
  layout_version: string;
  renderer_version: string;
  storage_bucket: string;
  storage_path: string;
  content_type: string;
  byte_size: number;
  dedupe_status: string;
  created_at: string;
}

export interface PersonRow {
  person_id: string;
  orgunit_id: string;
  display_name: string;
  status: string;
}

export interface OrgUnitRow {
  orgunit_id: string;
  parent_id: string | null;
  code: string;
  name: string;
  path: string;
  depth: number;
  status: string;
}

export interface JobRunRow {
  jobid: number;
  job_key: string;
  start_time: string | null;
  end_time: string | null;
  status: string | null;
  return_message: string | null;
}

export interface ShadowParityRow {
  session_id: string;
  orgunit_id: string;
  school_days: number;
  exact_match_total: number;
  substitution_events_total: number;
  divergence_total: number;
  exact_match_rate: number;
  v2_bug_open: number;
  last_updated: string;
}

export interface WeeklyLedgerRow {
  ledger_id: string;
  teacher_person_id: string;
  arrangement_id: string;
  arrangement_date: string;
  week_start: string;
  period: number;
}

export interface WeeklySubCountRow {
  teacher_person_id: string;
  week_start: string;
  count_live: number;
  count_total: number;
}
