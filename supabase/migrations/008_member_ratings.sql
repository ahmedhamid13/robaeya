-- ============================================================================
-- Roba'eya (رباعية) — 008 Post-Group 5-Star Member Ratings (Anonymous or Named)
-- Safe to run on an existing Robaeya Supabase database
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS rating_sum integer NOT NULL DEFAULT 0;
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS rating_count integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.member_ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  rater_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ratee_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  is_anonymous boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT member_ratings_no_self CHECK (rater_id <> ratee_id),
  CONSTRAINT member_ratings_unique_pair UNIQUE (group_id, rater_id, ratee_id)
);

CREATE INDEX IF NOT EXISTS idx_member_ratings_group_rater
  ON public.member_ratings (group_id, rater_id);
CREATE INDEX IF NOT EXISTS idx_member_ratings_group_ratee
  ON public.member_ratings (group_id, ratee_id);

ALTER TABLE public.member_ratings ENABLE ROW LEVEL SECURITY;

-- Harden profile insert & update protection against forging rating_sum/rating_count
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = id
    AND completed_count = 0
    AND rating_sum = 0
    AND rating_count = 0
  );

CREATE OR REPLACE FUNCTION public.protect_profile_completed_count()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF current_user IN ('authenticated', 'anon') THEN
    IF NEW.completed_count IS DISTINCT FROM OLD.completed_count THEN
      NEW.completed_count := OLD.completed_count;
    END IF;
    IF NEW.rating_sum IS DISTINCT FROM OLD.rating_sum THEN
      NEW.rating_sum := OLD.rating_sum;
    END IF;
    IF NEW.rating_count IS DISTINCT FROM OLD.rating_count THEN
      NEW.rating_count := OLD.rating_count;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_member_rating(
  p_group_id uuid,
  p_ratee_id uuid,
  p_rating smallint,
  p_is_anonymous boolean DEFAULT false
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rater_id uuid := auth.uid();
  v_group public.groups;
  v_rater_name text;
  v_rating_id uuid;
BEGIN
  IF v_rater_id IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً لتقييم الأعضاء.';
  END IF;

  IF p_ratee_id IS NULL OR p_ratee_id = v_rater_id THEN
    RAISE EXCEPTION 'لا يمكنك تقييم نفسك.';
  END IF;

  IF p_rating < 1 OR p_rating > 5 THEN
    RAISE EXCEPTION 'التقييم يجب أن يكون من ١ إلى ٥ نجوم.';
  END IF;

  SELECT * INTO v_group
  FROM public.groups
  WHERE id = p_group_id;

  IF v_group.id IS NULL THEN
    RAISE EXCEPTION 'المجموعة غير موجودة.';
  END IF;

  IF v_group.visibility = 'solo' THEN
    RAISE EXCEPTION 'لا يوجد تقييم للرباعيات الفردية.';
  END IF;

  IF v_group.status = 'cancelled' THEN
    RAISE EXCEPTION 'لا يمكن التقييم في مجموعة ملغاة.';
  END IF;

  IF NOT (
    v_group.status = 'completed'
    OR (v_group.status = 'active' AND v_group.event_date < public.robaeya_today())
  ) THEN
    RAISE EXCEPTION 'يمكن تقييم الأعضاء بعد انتهاء المجموعة أو إتمامها فقط.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = p_group_id AND user_id = v_rater_id
  ) THEN
    RAISE EXCEPTION 'أعضاء المجموعة فقط يمكنهم تقييم بعضهم.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = p_group_id AND user_id = p_ratee_id
  ) THEN
    RAISE EXCEPTION 'الشخص المحدد ليس عضواً في هذه المجموعة.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.member_ratings
    WHERE group_id = p_group_id AND rater_id = v_rater_id AND ratee_id = p_ratee_id
  ) THEN
    RAISE EXCEPTION 'لقد قمت بتقييم هذا العضو بالفعل في هذه المجموعة.';
  END IF;

  INSERT INTO public.member_ratings (group_id, rater_id, ratee_id, rating, is_anonymous)
  VALUES (p_group_id, v_rater_id, p_ratee_id, p_rating, COALESCE(p_is_anonymous, false))
  RETURNING id INTO v_rating_id;

  UPDATE public.profiles
  SET
    rating_sum = rating_sum + p_rating,
    rating_count = rating_count + 1
  WHERE id = p_ratee_id;

  SELECT COALESCE(full_name, 'مستخدم رباعية') INTO v_rater_name
  FROM public.profiles
  WHERE id = v_rater_id;

  INSERT INTO public.notifications (user_id, group_id, title, body)
  VALUES (
    p_ratee_id,
    p_group_id,
    'تقييم جديد في رباعية ' || v_group.mosque_name,
    CASE
      WHEN COALESCE(p_is_anonymous, false) THEN
        'حصلت على تقييم ' || p_rating::text || ' من ٥ نجوم من أحد أعضاء المجموعة.'
      ELSE
        'قيّمك ' || v_rater_name || ' بـ ' || p_rating::text || ' من ٥ نجوم.'
    END
  );

  RETURN v_rating_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_group_my_ratings(p_group_id uuid)
RETURNS TABLE (
  id uuid,
  direction text,
  ratee_id uuid,
  rating smallint,
  is_anonymous boolean,
  rater_name text,
  created_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT
    r.id,
    'submitted'::text AS direction,
    r.ratee_id,
    r.rating,
    r.is_anonymous,
    NULL::text AS rater_name,
    r.created_at
  FROM public.member_ratings r
  WHERE r.group_id = p_group_id
    AND r.rater_id = auth.uid()

  UNION ALL

  SELECT
    r.id,
    'received'::text AS direction,
    r.ratee_id,
    r.rating,
    r.is_anonymous,
    CASE WHEN r.is_anonymous THEN NULL ELSE COALESCE(p.full_name, 'عضو رباعية') END AS rater_name,
    r.created_at
  FROM public.member_ratings r
  LEFT JOIN public.profiles p ON p.id = r.rater_id
  WHERE r.group_id = p_group_id
    AND r.ratee_id = auth.uid()
  ORDER BY created_at DESC;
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
  creator_rating_avg double precision,
  creator_rating_count integer,
  event_date date,
  prayer_time text,
  mosque_name text,
  mosque_address text,
  mosque_lat double precision,
  mosque_lng double precision,
  max_members smallint,
  member_count bigint,
  join_mode text,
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
    CASE
      WHEN COALESCE(p.rating_count, 0) > 0 THEN ROUND((p.rating_sum::numeric / p.rating_count::numeric), 1)::double precision
      ELSE 0::double precision
    END AS creator_rating_avg,
    COALESCE(p.rating_count, 0) AS creator_rating_count,
    g.event_date,
    g.prayer_time,
    g.mosque_name,
    g.mosque_address,
    g.mosque_lat,
    g.mosque_lng,
    g.max_members,
    COUNT(gm.user_id) AS member_count,
    g.join_mode,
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
  GROUP BY g.id, p.full_name, p.completed_count, p.rating_sum, p.rating_count, up.pt
  HAVING COUNT(gm.user_id) < g.max_members
  ORDER BY distance_km ASC, g.event_date ASC
  LIMIT 50;
$$;

REVOKE ALL ON FUNCTION public.submit_member_rating(uuid, uuid, smallint, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_group_my_ratings(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.submit_member_rating(uuid, uuid, smallint, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_group_my_ratings(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_nearby_groups(double precision, double precision, double precision) TO authenticated, anon;
