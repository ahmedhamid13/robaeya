-- ============================================================================
-- Roba'eya (رباعية) — 003 Group Completion & User Trust Score (Incremental)
-- Safe to run on an existing Robaeya Supabase database
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS completed_count integer NOT NULL DEFAULT 0;

ALTER TABLE public.groups
  DROP CONSTRAINT IF EXISTS groups_status_check;

ALTER TABLE public.groups
  ADD CONSTRAINT groups_status_check CHECK (status IN ('active', 'completed', 'cancelled'));

CREATE OR REPLACE FUNCTION public.complete_robaeya_group(p_group_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_group public.groups;
  v_updated_members integer := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً.';
  END IF;

  SELECT * INTO v_group
  FROM public.groups
  WHERE id = p_group_id
  FOR UPDATE;

  IF v_group.id IS NULL THEN
    RAISE EXCEPTION 'المجموعة غير موجودة.';
  END IF;

  IF v_group.creator_id <> v_user_id THEN
    RAISE EXCEPTION 'منشئ المجموعة فقط يمكنه تأكيد إتمام الرباعية.';
  END IF;

  IF v_group.status <> 'active' THEN
    RAISE EXCEPTION 'هذه المجموعة مغلقة أو مكتملة بالفعل.';
  END IF;

  UPDATE public.groups
  SET status = 'completed'
  WHERE id = p_group_id;

  UPDATE public.profiles p
  SET completed_count = p.completed_count + 1
  FROM public.group_members gm
  WHERE gm.group_id = p_group_id
    AND gm.user_id = p.id;

  GET DIAGNOSTICS v_updated_members = ROW_COUNT;

  INSERT INTO public.notifications (user_id, group_id, title, body)
  SELECT
    gm.user_id,
    p_group_id,
    'تقبّل الله! تم إتمام رباعية ' || v_group.mosque_name,
    'تم تأكيد إتمام أعمال الرباعية وإغلاق المجموعة، وتمت إضافة +١ إلى رصيد رباعياتك.'
  FROM public.group_members gm
  WHERE gm.group_id = p_group_id
    AND gm.user_id <> v_user_id;

  RETURN v_updated_members;
END;
$$;

DROP FUNCTION IF EXISTS public.get_nearby_groups(double precision, double precision, double precision);
CREATE OR REPLACE FUNCTION public.get_nearby_groups(
  p_lat double precision,
  p_lng double precision,
  p_radius_km double precision DEFAULT 25
)
RETURNS TABLE (
  id uuid,
  creator_id uuid,
  creator_name text,
  creator_completed_count integer,
  event_date date,
  prayer_time text,
  mosque_name text,
  mosque_address text,
  mosque_lat double precision,
  mosque_lng double precision,
  max_members smallint,
  member_count bigint,
  description text,
  distance_km double precision,
  created_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public, extensions
AS $$
  WITH user_point AS (
    SELECT ST_SetSRID(ST_MakePoint(p_lng, p_lat), 4326)::geography AS pt
  )
  SELECT
    g.id,
    g.creator_id,
    COALESCE(p.full_name, 'مستخدم رباعية') AS creator_name,
    COALESCE(p.completed_count, 0) AS creator_completed_count,
    g.event_date,
    g.prayer_time,
    g.mosque_name,
    g.mosque_address,
    g.mosque_lat,
    g.mosque_lng,
    g.max_members,
    COUNT(gm.user_id) AS member_count,
    g.description,
    ROUND((ST_Distance(g.location, up.pt) / 1000.0)::numeric, 2)::double precision AS distance_km,
    g.created_at
  FROM public.groups g
  CROSS JOIN user_point up
  LEFT JOIN public.profiles p ON p.id = g.creator_id
  LEFT JOIN public.group_members gm ON gm.group_id = g.id
  WHERE g.visibility = 'public'
    AND g.status = 'active'
    AND g.event_date >= public.robaeya_today()
    AND p_lat BETWEEN -90 AND 90
    AND p_lng BETWEEN -180 AND 180
    AND ST_DWithin(
      g.location,
      up.pt,
      LEAST(GREATEST(COALESCE(p_radius_km, 25), 1), 300) * 1000.0
    )
  GROUP BY g.id, p.full_name, p.completed_count, up.pt
  HAVING COUNT(gm.user_id) < g.max_members
  ORDER BY distance_km ASC, g.event_date ASC
  LIMIT 50;
$$;

REVOKE ALL ON FUNCTION public.complete_robaeya_group(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_robaeya_group(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_nearby_groups(double precision, double precision, double precision) TO authenticated, anon;
