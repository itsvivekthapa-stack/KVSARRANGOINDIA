// Phase 6 · M1 — typed shim over the api_read schema.
// The generated Supabase types only cover the public schema, so we cast
// to `any` here in a single place and expose narrow row types below.
// When Phase 5 view definitions change, only this file needs updating.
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

export interface NotificationRow {
  id: string;
  kind: string;
  subject: string;
  body_md: string | null;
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
