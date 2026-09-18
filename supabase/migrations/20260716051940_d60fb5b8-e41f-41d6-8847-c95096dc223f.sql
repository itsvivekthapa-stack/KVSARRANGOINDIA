
-- 1) Extend arrangements with link + audit fields
ALTER TABLE public.arrangements
  ADD COLUMN IF NOT EXISTS run_id uuid REFERENCES public.arrangement_runs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS last_edited_by uuid,
  ADD COLUMN IF NOT EXISTS last_edited_by_name text,
  ADD COLUMN IF NOT EXISTS last_edited_at timestamptz,
  ADD COLUMN IF NOT EXISTS edit_count integer NOT NULL DEFAULT 0;

-- 2) Drafts table
CREATE TABLE IF NOT EXISTS public.arrangement_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  arrangement_id uuid NOT NULL REFERENCES public.arrangements(id) ON DELETE CASCADE,
  base_run_id uuid REFERENCES public.arrangement_runs(id) ON DELETE SET NULL,
  payload jsonb NOT NULL,
  diff jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by uuid NOT NULL,
  created_by_name text,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.arrangement_drafts TO authenticated;
GRANT ALL ON public.arrangement_drafts TO service_role;

ALTER TABLE public.arrangement_drafts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Primary admin can read drafts" ON public.arrangement_drafts;
DROP POLICY IF EXISTS "Primary admin can insert drafts" ON public.arrangement_drafts;
DROP POLICY IF EXISTS "Primary admin can update drafts" ON public.arrangement_drafts;
DROP POLICY IF EXISTS "Primary admin can delete drafts" ON public.arrangement_drafts;

CREATE POLICY "Primary admin can read drafts" ON public.arrangement_drafts
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "Primary admin can insert drafts" ON public.arrangement_drafts
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "Primary admin can update drafts" ON public.arrangement_drafts
  FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'super_admin')) WITH CHECK (public.has_role(auth.uid(), 'super_admin'));
CREATE POLICY "Primary admin can delete drafts" ON public.arrangement_drafts
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'super_admin'));

DROP TRIGGER IF EXISTS trg_arrangement_drafts_updated_at ON public.arrangement_drafts;
CREATE TRIGGER trg_arrangement_drafts_updated_at
  BEFORE UPDATE ON public.arrangement_drafts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_arrangement_drafts_arrangement ON public.arrangement_drafts(arrangement_id);
CREATE INDEX IF NOT EXISTS idx_arrangement_drafts_status ON public.arrangement_drafts(status);

-- 3) RPC: open (or reuse) a draft for an arrangement
CREATE OR REPLACE FUNCTION public.open_arrangement_draft(_arrangement_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _uname text;
  _existing uuid;
  _run_id uuid;
  _payload jsonb;
BEGIN
  IF NOT public.has_role(_uid, 'super_admin') THEN
    RAISE EXCEPTION 'Only the primary administrator can open drafts';
  END IF;

  SELECT id INTO _existing
    FROM public.arrangement_drafts
   WHERE arrangement_id = _arrangement_id AND status = 'open'
   ORDER BY created_at DESC
   LIMIT 1;
  IF _existing IS NOT NULL THEN
    RETURN _existing;
  END IF;

  SELECT run_id INTO _run_id FROM public.arrangements WHERE id = _arrangement_id;
  IF _run_id IS NULL THEN
    RAISE EXCEPTION 'This arrangement has no structured data and cannot be edited';
  END IF;

  SELECT to_jsonb(r) INTO _payload FROM public.arrangement_runs r WHERE r.id = _run_id;
  IF _payload IS NULL THEN
    RAISE EXCEPTION 'Structured data missing for this arrangement';
  END IF;

  SELECT name INTO _uname FROM public.profiles WHERE id = _uid;

  INSERT INTO public.arrangement_drafts(arrangement_id, base_run_id, payload, created_by, created_by_name)
  VALUES (_arrangement_id, _run_id, _payload, _uid, _uname)
  RETURNING id INTO _existing;

  RETURN _existing;
END;
$$;

-- 4) RPC: publish draft — swap file, preserve original uploader
CREATE OR REPLACE FUNCTION public.publish_arrangement_draft(
  _draft_id uuid,
  _new_file_url text,
  _new_file_type text,
  _new_payload jsonb,
  _diff jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _uname text;
  _arr_id uuid;
  _run_id uuid;
BEGIN
  IF NOT public.has_role(_uid, 'super_admin') THEN
    RAISE EXCEPTION 'Only the primary administrator can publish drafts';
  END IF;

  SELECT arrangement_id INTO _arr_id FROM public.arrangement_drafts WHERE id = _draft_id;
  IF _arr_id IS NULL THEN
    RAISE EXCEPTION 'Draft not found';
  END IF;

  SELECT name INTO _uname FROM public.profiles WHERE id = _uid;

  SELECT run_id INTO _run_id FROM public.arrangements WHERE id = _arr_id;

  -- update the structured payload in place so future edits use the latest data
  IF _run_id IS NOT NULL THEN
    UPDATE public.arrangement_runs
       SET cells = COALESCE(_new_payload->'cells', cells),
           assignments = COALESCE(_new_payload->'assignments', assignments),
           updated_at = now()
     WHERE id = _run_id;
  END IF;

  -- swap file + record audit (uploaded_by / uploaded_by_name intentionally untouched)
  UPDATE public.arrangements
     SET file_url = _new_file_url,
         file_type = _new_file_type,
         last_edited_by = _uid,
         last_edited_by_name = _uname,
         last_edited_at = now(),
         edit_count = edit_count + 1
   WHERE id = _arr_id;

  UPDATE public.arrangement_drafts
     SET status = 'published',
         payload = _new_payload,
         diff = _diff,
         updated_at = now()
   WHERE id = _draft_id;

  RETURN _arr_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.discard_arrangement_draft(_draft_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'super_admin') THEN
    RAISE EXCEPTION 'Only the primary administrator can discard drafts';
  END IF;
  UPDATE public.arrangement_drafts SET status = 'discarded', updated_at = now() WHERE id = _draft_id;
END;
$$;
