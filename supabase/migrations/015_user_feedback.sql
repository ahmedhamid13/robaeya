-- ============================================================
-- Migration 015: Logged-in User Feedback & Complaints System
-- - Stores bugs, feature requests, and abuse reports
-- - Strictly authenticated users only (max 5 submissions / 24h)
-- - Users can view ONLY their own submissions (status tracking)
-- - Owner-only inbox view (`feedback_inbox`) with security_invoker
-- ============================================================

CREATE TABLE IF NOT EXISTS public.user_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('bug', 'feature', 'abuse')),
  subject text NOT NULL CHECK (char_length(btrim(subject)) BETWEEN 4 AND 120),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 10 AND 1500),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed', 'resolved')),
  page_path text CHECK (page_path IS NULL OR char_length(page_path) <= 200),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Single compact index serving both user history and 24h anti-spam rate limit
CREATE INDEX IF NOT EXISTS idx_user_feedback_user_created
  ON public.user_feedback (user_id, created_at DESC);

ALTER TABLE public.user_feedback ENABLE ROW LEVEL SECURITY;

-- Users can read ONLY their own submitted feedback
DROP POLICY IF EXISTS "user_feedback_select_own" ON public.user_feedback;
CREATE POLICY "user_feedback_select_own"
  ON public.user_feedback
  FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Block all direct client writes (including TRUNCATE/TRIGGER/REFERENCES); inserts go strictly through rate-limited RPC
REVOKE ALL ON public.user_feedback FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.user_feedback TO authenticated;

-- Rate-limited RPC for logged-in users to submit feedback
CREATE OR REPLACE FUNCTION public.submit_user_feedback(
  p_category text,
  p_subject text,
  p_message text,
  p_page_path text DEFAULT NULL
)
RETURNS TABLE (
  id uuid,
  category text,
  subject text,
  message text,
  status text,
  page_path text,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_cat text := lower(btrim(coalesce(p_category, '')));
  v_sub text := btrim(coalesce(p_subject, ''));
  v_msg text := btrim(coalesce(p_message, ''));
  v_path text := nullif(left(btrim(coalesce(p_page_path, '')), 200), '');
  v_recent_count int;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;

  -- Serialize per-user feedback writes to prevent concurrent 5/24h rate-limit bypass
  PERFORM pg_advisory_xact_lock(hashtext('submit_user_feedback:' || v_uid::text));

  IF v_cat NOT IN ('bug', 'feature', 'abuse') THEN
    RAISE EXCEPTION 'INVALID_CATEGORY';
  END IF;

  IF char_length(v_sub) < 4 OR char_length(v_sub) > 120 THEN
    RAISE EXCEPTION 'INVALID_SUBJECT_LENGTH';
  END IF;

  IF char_length(v_msg) < 10 OR char_length(v_msg) > 1500 THEN
    RAISE EXCEPTION 'INVALID_MESSAGE_LENGTH';
  END IF;

  -- Anti-spam limit: max 5 feedback submissions per user per 24 hours
  SELECT count(*) INTO v_recent_count
  FROM public.user_feedback f
  WHERE f.user_id = v_uid
    AND f.created_at >= now() - interval '24 hours';

  IF v_recent_count >= 5 THEN
    RAISE EXCEPTION 'FEEDBACK_RATE_LIMITED';
  END IF;

  RETURN QUERY
  INSERT INTO public.user_feedback (user_id, category, subject, message, page_path)
  VALUES (v_uid, v_cat, v_sub, v_msg, v_path)
  RETURNING
    public.user_feedback.id,
    public.user_feedback.category,
    public.user_feedback.subject,
    public.user_feedback.message,
    public.user_feedback.status,
    public.user_feedback.page_path,
    public.user_feedback.created_at;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_user_feedback(text, text, text, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.submit_user_feedback(text, text, text, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.submit_user_feedback(text, text, text, text) TO authenticated;

-- Owner-only inbox view (accessible from Supabase Dashboard / SQL Editor only)
CREATE OR REPLACE VIEW public.feedback_inbox
WITH (security_invoker = true)
AS
SELECT
  f.id,
  f.created_at,
  f.status,
  f.category,
  f.subject,
  f.message,
  f.page_path,
  f.user_id,
  p.full_name AS user_name,
  p.country_code AS user_country
FROM public.user_feedback f
LEFT JOIN public.profiles p ON p.id = f.user_id
ORDER BY f.created_at DESC;

REVOKE ALL ON public.feedback_inbox FROM PUBLIC, anon, authenticated;

-- Allow 'feedback_submit' in log_app_event() analytics allowlist
CREATE OR REPLACE FUNCTION public.log_app_event(
  p_event_name text,
  p_path text DEFAULT '/',
  p_referrer text DEFAULT NULL,
  p_utm_source text DEFAULT NULL,
  p_device_type text DEFAULT 'unknown',
  p_is_pwa boolean DEFAULT false,
  p_session_id text DEFAULT NULL,
  p_meta jsonb DEFAULT '{}'::jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event text := lower(trim(COALESCE(p_event_name, '')));
  v_path text := left(trim(COALESCE(p_path, '/')), 200);
  v_ref text := NULLIF(left(lower(trim(COALESCE(p_referrer, ''))), 120), '');
  v_utm text := NULLIF(left(lower(trim(COALESCE(p_utm_source, ''))), 80), '');
  v_device text := lower(trim(COALESCE(p_device_type, 'unknown')));
  v_session text := NULLIF(left(trim(COALESCE(p_session_id, '')), 64), '');
  v_meta jsonb := CASE
    WHEN p_meta IS NOT NULL AND jsonb_typeof(p_meta) = 'object' AND octet_length(p_meta::text) <= 512
      THEN p_meta
    ELSE '{}'::jsonb
  END;
  v_recent_session_count integer := 0;
  v_recent_global_count integer := 0;
BEGIN
  IF v_event NOT IN (
    'app_open',
    'page_view',
    'auth_signup',
    'auth_login',
    'group_create',
    'group_join',
    'group_join_request',
    'group_complete',
    'share_whatsapp',
    'share_native',
    'calendar_download',
    'status_card_download',
    'feedback_submit'
  ) THEN
    RETURN;
  END IF;

  IF v_device NOT IN ('mobile', 'tablet', 'desktop', 'unknown') THEN
    v_device := 'unknown';
  END IF;

  IF v_path = '' THEN
    v_path := '/';
  END IF;

  IF v_session IS NOT NULL THEN
    SELECT COUNT(*) INTO v_recent_session_count
    FROM public.app_analytics_events
    WHERE session_id = v_session
      AND created_at >= now() - INTERVAL '1 minute';
    IF v_recent_session_count >= 60 THEN
      RETURN;
    END IF;
  END IF;

  SELECT COUNT(*) INTO v_recent_global_count
  FROM public.app_analytics_events
  WHERE created_at >= now() - INTERVAL '1 minute';
  IF v_recent_global_count >= 1000 THEN
    RETURN;
  END IF;

  INSERT INTO public.app_analytics_events (
    event_name, path, referrer, utm_source, device_type, is_pwa, session_id, user_id, meta
  )
  VALUES (
    v_event, v_path, v_ref, v_utm, v_device, COALESCE(p_is_pwa, false), v_session, auth.uid(), v_meta
  );
END;
$$;

REVOKE ALL ON FUNCTION public.log_app_event(text, text, text, text, text, boolean, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.log_app_event(text, text, text, text, text, boolean, text, jsonb) TO anon, authenticated;
