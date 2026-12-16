-- ============================================================================
-- Roba'eya (رباعية) — 013 Private Owner-Only App Usage & Behavior Analytics
-- Zero PII, write-only RPC for clients, read-only for Supabase project owner
-- (Dashboard / SQL Editor / service_role ONLY — zero public/user SELECT access).
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.app_analytics_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  event_name text NOT NULL CHECK (
    event_name IN (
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
      'status_card_download'
    )
  ),
  path text NOT NULL CHECK (char_length(path) <= 200),
  referrer text CHECK (referrer IS NULL OR char_length(referrer) <= 120),
  utm_source text CHECK (utm_source IS NULL OR char_length(utm_source) <= 80),
  device_type text NOT NULL DEFAULT 'unknown' CHECK (device_type IN ('mobile', 'tablet', 'desktop', 'unknown')),
  is_pwa boolean NOT NULL DEFAULT false,
  session_id text CHECK (session_id IS NULL OR char_length(session_id) <= 64),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_analytics_created_at
  ON public.app_analytics_events (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_analytics_event_created
  ON public.app_analytics_events (event_name, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_analytics_session
  ON public.app_analytics_events (session_id, created_at DESC)
  WHERE session_id IS NOT NULL;

ALTER TABLE public.app_analytics_events ENABLE ROW LEVEL SECURITY;

-- Strict owner-only read protection: NO anon or authenticated user can SELECT/UPDATE/DELETE
REVOKE ALL ON public.app_analytics_events FROM PUBLIC, anon, authenticated;

-- Write-only SECURITY DEFINER RPC for lightweight anonymous/authenticated event logging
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
    'status_card_download'
  ) THEN
    RETURN;
  END IF;

  IF v_device NOT IN ('mobile', 'tablet', 'desktop', 'unknown') THEN
    v_device := 'unknown';
  END IF;

  IF v_path = '' THEN
    v_path := '/';
  END IF;

  INSERT INTO public.app_analytics_events (
    event_name,
    path,
    referrer,
    utm_source,
    device_type,
    is_pwa,
    session_id,
    user_id,
    meta
  )
  VALUES (
    v_event,
    v_path,
    v_ref,
    v_utm,
    v_device,
    COALESCE(p_is_pwa, false),
    v_session,
    auth.uid(),
    v_meta
  );
END;
$$;

REVOKE ALL ON FUNCTION public.log_app_event(text, text, text, text, text, boolean, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.log_app_event(text, text, text, text, text, boolean, text, jsonb) TO anon, authenticated;

-- Owner-only SQL Views (visible in Supabase Dashboard / SQL Editor only)
CREATE OR REPLACE VIEW public.analytics_daily_summary AS
SELECT
  (created_at AT TIME ZONE 'Africa/Cairo')::date AS day_cairo,
  COUNT(*) FILTER (WHERE event_name = 'app_open') AS app_opens,
  COUNT(DISTINCT session_id) AS unique_sessions,
  COUNT(DISTINCT user_id) AS active_logged_in_users,
  COUNT(*) FILTER (WHERE event_name = 'page_view') AS page_views,
  COUNT(*) FILTER (WHERE event_name = 'auth_signup') AS signups,
  COUNT(*) FILTER (WHERE event_name = 'auth_login') AS logins,
  COUNT(*) FILTER (WHERE event_name = 'group_create') AS groups_created,
  COUNT(*) FILTER (WHERE event_name = 'group_join') AS groups_joined,
  COUNT(*) FILTER (WHERE event_name = 'group_join_request') AS join_requests,
  COUNT(*) FILTER (WHERE event_name = 'group_complete') AS groups_completed,
  COUNT(*) FILTER (WHERE event_name IN ('share_whatsapp', 'share_native')) AS shares,
  COUNT(*) FILTER (WHERE event_name = 'calendar_download') AS calendar_downloads,
  COUNT(*) FILTER (WHERE event_name = 'status_card_download') AS status_cards
FROM public.app_analytics_events
GROUP BY 1
ORDER BY 1 DESC;

CREATE OR REPLACE VIEW public.analytics_traffic_sources AS
SELECT
  COALESCE(utm_source, referrer, 'direct') AS source,
  COUNT(*) AS opens,
  COUNT(DISTINCT session_id) AS unique_sessions,
  COUNT(*) FILTER (WHERE device_type = 'mobile') AS mobile_opens,
  COUNT(*) FILTER (WHERE is_pwa = true) AS pwa_opens,
  MAX(created_at) AS last_seen_at
FROM public.app_analytics_events
WHERE event_name = 'app_open'
  AND created_at >= now() - INTERVAL '30 days'
GROUP BY 1
ORDER BY opens DESC;

CREATE OR REPLACE VIEW public.analytics_feature_usage AS
SELECT
  event_name,
  COUNT(*) AS total_events,
  COUNT(DISTINCT session_id) AS unique_sessions,
  COUNT(DISTINCT user_id) AS unique_users
FROM public.app_analytics_events
WHERE created_at >= now() - INTERVAL '30 days'
GROUP BY 1
ORDER BY total_events DESC;

REVOKE ALL ON public.analytics_daily_summary FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.analytics_traffic_sources FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.analytics_feature_usage FROM PUBLIC, anon, authenticated;

-- Extend monthly cleanup to also prune analytics events older than 90 days
CREATE OR REPLACE FUNCTION public.cleanup_expired_groups()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted integer;
BEGIN
  DELETE FROM public.groups
  WHERE event_date < (public.robaeya_today() - INTERVAL '30 days')::date
     OR (status = 'cancelled' AND created_at < now() - INTERVAL '30 days');

  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  DELETE FROM public.notifications
  WHERE created_at < now() - INTERVAL '30 days';

  DELETE FROM public.app_analytics_events
  WHERE created_at < now() - INTERVAL '90 days';

  RETURN v_deleted;
END;
$$;
