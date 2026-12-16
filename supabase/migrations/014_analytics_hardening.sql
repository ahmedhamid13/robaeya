-- ============================================================================
-- Roba'eya (رباعية) — 014 Analytics Hardening
-- 1. Set security_invoker = true on all 3 owner-only analytics views
--    (eliminates Supabase Security Advisor 0010_security_definer_view warning).
-- 2. Add lightweight per-session (60/min) & global circuit-breaker (1000/min)
--    rate guards inside log_app_event() to protect Free Tier storage from spam.
-- 3. Re-state explicit cleanup_expired_groups() ACLs.
-- ============================================================================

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

  -- Per-session rate guard (max 60 events/min per browser session)
  IF v_session IS NOT NULL THEN
    SELECT COUNT(*) INTO v_recent_session_count
    FROM public.app_analytics_events
    WHERE session_id = v_session
      AND created_at >= now() - INTERVAL '1 minute';
    IF v_recent_session_count >= 60 THEN
      RETURN;
    END IF;
  END IF;

  -- Global circuit breaker (max 1000 events/min total to protect 500MB free storage)
  SELECT COUNT(*) INTO v_recent_global_count
  FROM public.app_analytics_events
  WHERE created_at >= now() - INTERVAL '1 minute';
  IF v_recent_global_count >= 1000 THEN
    RETURN;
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

CREATE OR REPLACE VIEW public.analytics_daily_summary
WITH (security_invoker = true) AS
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

CREATE OR REPLACE VIEW public.analytics_traffic_sources
WITH (security_invoker = true) AS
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

CREATE OR REPLACE VIEW public.analytics_feature_usage
WITH (security_invoker = true) AS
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

REVOKE ALL ON FUNCTION public.cleanup_expired_groups() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_groups() TO service_role;
