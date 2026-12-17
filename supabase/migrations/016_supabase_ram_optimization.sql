-- ============================================================================
-- Migration 016: Supabase Free-Tier (512 MB Nano) RAM, CPU & Index Optimization
-- 1. Drop redundant B-tree indexes consuming shared_buffers RAM & write IOPS.
-- 2. Partialize heavy PostGIS GiST index (`idx_groups_location`) to active public groups.
-- 3. Optimize `notifications` & `group_join_requests` indexes (eliminate sorts & seq scans).
-- 4. Cap `COUNT(*)` rate-guard scans in `log_app_event()` with `LIMIT` subqueries.
-- 5. Make `get_my_active_groups()` STABLE read-only (remove per-page FOR UPDATE sync).
-- 6. Scope `create_robaeya_group()` lifecycle sync to current user only.
-- ============================================================================

-- 1. Drop redundant / overlapping indexes
DROP INDEX IF EXISTS public.idx_member_ratings_group_rater;
DROP INDEX IF EXISTS public.idx_analytics_event_created;

ALTER TABLE public.groups DROP CONSTRAINT IF EXISTS groups_invite_code_key;
DROP INDEX IF EXISTS public.idx_groups_invite_code;
CREATE UNIQUE INDEX IF NOT EXISTS idx_groups_invite_code_unique
  ON public.groups (upper(invite_code))
  WHERE invite_code IS NOT NULL;

-- 2. Partialize PostGIS GiST index (only active public groups are searched spatially)
DROP INDEX IF EXISTS public.idx_groups_location;
CREATE INDEX idx_groups_location
  ON public.groups USING GIST (location)
  WHERE status = 'active' AND visibility = 'public';

-- 3. Optimize notifications & join_requests indexes
DROP INDEX IF EXISTS public.idx_notifications_user_unread;
CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON public.notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread_only
  ON public.notifications (user_id)
  WHERE is_read = false;

CREATE INDEX IF NOT EXISTS idx_join_requests_group_user_created
  ON public.group_join_requests (group_id, user_id, created_at DESC);

-- 4. Cap COUNT(*) scans in log_app_event() with LIMIT subqueries to prevent O(N^2) CPU spikes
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

  -- Short-circuiting per-session rate guard (stops scanning at 60 rows)
  IF v_session IS NOT NULL THEN
    SELECT COUNT(*) INTO v_recent_session_count
    FROM (
      SELECT 1
      FROM public.app_analytics_events
      WHERE session_id = v_session
        AND created_at >= now() - INTERVAL '1 minute'
      LIMIT 60
    ) s;
    IF v_recent_session_count >= 60 THEN
      RETURN;
    END IF;
  END IF;

  -- Short-circuiting global circuit breaker (stops scanning at 1000 rows)
  SELECT COUNT(*) INTO v_recent_global_count
  FROM (
    SELECT 1
    FROM public.app_analytics_events
    WHERE created_at >= now() - INTERVAL '1 minute'
    LIMIT 1000
  ) g;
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

-- 5. Make get_my_active_groups() pure STABLE read-only (no FOR UPDATE row locks on read pages)
CREATE OR REPLACE FUNCTION public.get_my_active_groups()
RETURNS TABLE (
  id uuid, event_date date, prayer_time text, mosque_name text,
  mosque_address text, max_members smallint, visibility text, role text, member_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT
    g.id, g.event_date, g.prayer_time, g.mosque_name, g.mosque_address,
    g.max_members, g.visibility, my_gm.role,
    (SELECT COUNT(*) FROM public.group_members gm2 WHERE gm2.group_id = g.id) AS member_count
  FROM public.groups g
  JOIN public.group_members my_gm
    ON my_gm.group_id = g.id AND my_gm.user_id = auth.uid()
  WHERE g.status = 'active'
    AND now() < public.robaeya_group_start_at(g.event_date, g.prayer_time) + INTERVAL '48 hours'
  ORDER BY g.event_date ASC
  LIMIT 6;
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_active_groups() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_active_groups() TO authenticated;

-- 6. Scope create_robaeya_group() lifecycle sync to current user only (not global)
CREATE OR REPLACE FUNCTION public.create_robaeya_group(
  p_event_date date,
  p_prayer_time text,
  p_mosque_name text,
  p_mosque_address text,
  p_mosque_osm_id text,
  p_mosque_lat double precision,
  p_mosque_lng double precision,
  p_max_members smallint DEFAULT 5,
  p_visibility text DEFAULT 'public',
  p_description text DEFAULT NULL,
  p_join_mode text DEFAULT 'instant'
)
RETURNS public.groups
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_same_day_group uuid;
  v_active_count int;
  v_max_members smallint;
  v_join_mode text;
  v_invite_code text := NULL;
  v_group public.groups;
  v_attempts int := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً لإنشاء مجموعة.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text));
  PERFORM public.sync_my_group_time_lifecycle();

  INSERT INTO public.profiles (id, full_name)
  VALUES (v_user_id, 'مستخدم رباعية')
  ON CONFLICT (id) DO NOTHING;

  IF p_prayer_time NOT IN ('dhuhr', 'asr') THEN
    RAISE EXCEPTION 'ميعاد الصلاة يجب أن يكون الظهر أو العصر فقط.';
  END IF;

  IF p_event_date < public.robaeya_today() THEN
    RAISE EXCEPTION 'يجب اختيار تاريخ اليوم أو تاريخ قادم.';
  END IF;

  IF now() >= public.robaeya_group_start_at(p_event_date, p_prayer_time) THEN
    RAISE EXCEPTION 'فات موعد هذه الصلاة اليوم. اختر صلاة العصر أو يوماً قادماً.';
  END IF;

  SELECT g.id INTO v_same_day_group
  FROM public.groups g
  JOIN public.group_members gm ON gm.group_id = g.id
  WHERE gm.user_id = v_user_id
    AND g.status = 'active'
    AND g.event_date = p_event_date
  LIMIT 1;

  IF v_same_day_group IS NOT NULL THEN
    RAISE EXCEPTION 'لديك رباعية نشطة بالفعل في نفس هذا اليوم. يمكنك اختيار يوم آخر.';
  END IF;

  SELECT count(*) INTO v_active_count
  FROM public.groups g
  JOIN public.group_members gm ON gm.group_id = g.id
  WHERE gm.user_id = v_user_id
    AND g.status = 'active'
    AND now() < public.robaeya_group_start_at(g.event_date, g.prayer_time);

  IF v_active_count >= 3 THEN
    RAISE EXCEPTION 'وصلت للحد الأقصى وهو ٣ رباعيات نشطة في أيام مختلفة.';
  END IF;

  IF p_visibility NOT IN ('public', 'private', 'solo') THEN
    RAISE EXCEPTION 'نوع الرباعية غير صالح.';
  END IF;

  IF p_visibility = 'solo' THEN
    v_max_members := 1;
    v_join_mode := 'instant';
  ELSE
    IF p_max_members < 2 OR p_max_members > 5 THEN
      RAISE EXCEPTION 'عدد أفراد المجموعة يجب أن يكون بين ٢ و ٥ أفراد.';
    END IF;
    v_max_members := p_max_members;
    IF p_visibility = 'public' THEN
      IF COALESCE(p_join_mode, 'instant') NOT IN ('instant', 'approval') THEN
        RAISE EXCEPTION 'طريقة الانضمام غير صالحة.';
      END IF;
      v_join_mode := COALESCE(p_join_mode, 'instant');
    ELSE
      v_join_mode := 'instant';
    END IF;
  END IF;

  IF trim(COALESCE(p_mosque_name, '')) = '' OR trim(COALESCE(p_mosque_osm_id, '')) = '' THEN
    RAISE EXCEPTION 'يجب اختيار مسجد من الخريطة أولاً.';
  END IF;

  IF p_visibility = 'private' THEN
    LOOP
      v_attempts := v_attempts + 1;
      v_invite_code := public.generate_invite_code();
      EXIT WHEN NOT EXISTS (
        SELECT 1 FROM public.groups WHERE upper(invite_code) = upper(v_invite_code)
      );
      IF v_attempts > 20 THEN
        RAISE EXCEPTION 'تعذر توليد كود دعوة، حاول مرة أخرى.';
      END IF;
    END LOOP;
  END IF;

  INSERT INTO public.groups (
    creator_id, event_date, prayer_time, mosque_name, mosque_address,
    mosque_osm_id, mosque_lat, mosque_lng, location, max_members,
    visibility, join_mode, invite_code, description, status
  )
  VALUES (
    v_user_id, p_event_date, p_prayer_time, trim(p_mosque_name),
    NULLIF(trim(COALESCE(p_mosque_address, '')), ''), trim(p_mosque_osm_id),
    p_mosque_lat, p_mosque_lng,
    ST_SetSRID(ST_MakePoint(p_mosque_lng, p_mosque_lat), 4326)::geography,
    v_max_members, p_visibility, v_join_mode, v_invite_code,
    NULLIF(trim(COALESCE(p_description, '')), ''), 'active'
  )
  RETURNING * INTO v_group;

  INSERT INTO public.group_members (group_id, user_id, role)
  VALUES (v_group.id, v_user_id, 'creator');

  UPDATE public.group_join_requests r
  SET status = 'cancelled', responded_at = now()
  FROM public.groups g
  WHERE r.group_id = g.id
    AND r.user_id = v_user_id
    AND r.status = 'pending'
    AND (g.event_date = p_event_date OR (v_active_count + 1) >= 3);

  RETURN v_group;
END;
$$;

REVOKE ALL ON FUNCTION public.create_robaeya_group(date, text, text, text, text, double precision, double precision, smallint, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_robaeya_group(date, text, text, text, text, double precision, double precision, smallint, text, text, text) TO authenticated;
