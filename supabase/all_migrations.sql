-- ============================================================================
-- Roba'eya (رباعية) — 001 Initial Schema
-- Extensions, tables, indexes, and automatic profile creation trigger
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Helper: current local date in Africa/Cairo (used to determine active groups)
CREATE OR REPLACE FUNCTION public.robaeya_today()
RETURNS date
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT (now() AT TIME ZONE 'Africa/Cairo')::date;
$$;

-- 1. Profiles table (mirrors auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  country_code text NOT NULL DEFAULT 'EG',
  completed_count integer NOT NULL DEFAULT 0 CHECK (completed_count >= 0),
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS country_code text NOT NULL DEFAULT 'EG';
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS completed_count integer NOT NULL DEFAULT 0;
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS rating_sum integer NOT NULL DEFAULT 0;
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS rating_count integer NOT NULL DEFAULT 0;
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS phone text CHECK (phone IS NULL OR phone ~ '^\+[1-9][0-9]{7,14}$');

-- Automatically create a profile row on new signup (Email/Password or Google OAuth)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name text;
  v_country text;
  v_phone text;
  v_avatar text;
BEGIN
  v_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'name'), ''),
    NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
    'مستخدم رباعية'
  );
  v_country := upper(COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'country_code'), ''),
    'EG'
  ));
  v_phone := NULLIF(trim(COALESCE(NEW.raw_user_meta_data ->> 'phone', '')), '');
  IF v_phone IS NOT NULL AND v_phone !~ '^\+[1-9][0-9]{7,14}$' THEN
    v_phone := NULL;
  END IF;
  v_avatar := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'avatar_url'), ''),
    NULLIF(trim(NEW.raw_user_meta_data ->> 'picture'), '')
  );

  INSERT INTO public.profiles (id, full_name, country_code, phone, avatar_url)
  VALUES (NEW.id, v_name, v_country, v_phone, v_avatar)
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 2. Groups table (مجموعات الرباعية)
CREATE TABLE IF NOT EXISTS public.groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  event_date date NOT NULL,
  prayer_time text NOT NULL CHECK (prayer_time IN ('dhuhr', 'asr')),
  mosque_name text NOT NULL CHECK (char_length(trim(mosque_name)) BETWEEN 2 AND 160),
  mosque_address text,
  mosque_osm_id text NOT NULL CHECK (char_length(trim(mosque_osm_id)) > 0),
  mosque_lat double precision NOT NULL CHECK (mosque_lat BETWEEN -90 AND 90),
  mosque_lng double precision NOT NULL CHECK (mosque_lng BETWEEN -180 AND 180),
  location geography(Point, 4326) NOT NULL,
  max_members smallint NOT NULL DEFAULT 5 CHECK (max_members BETWEEN 1 AND 5),
  visibility text NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private', 'solo')),
  join_mode text NOT NULL DEFAULT 'instant' CHECK (join_mode IN ('instant', 'approval')),
  invite_code text UNIQUE,
  description text CHECK (description IS NULL OR char_length(description) <= 1000),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled')),
  close_reminder_sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT groups_visibility_members_check CHECK (
    (visibility = 'solo' AND max_members = 1 AND invite_code IS NULL)
    OR (visibility IN ('public', 'private') AND max_members BETWEEN 2 AND 5)
  )
);

CREATE INDEX IF NOT EXISTS idx_groups_location ON public.groups USING GIST (location);
CREATE INDEX IF NOT EXISTS idx_groups_active_lookup
  ON public.groups (status, visibility, event_date);
CREATE INDEX IF NOT EXISTS idx_groups_creator ON public.groups (creator_id);
CREATE INDEX IF NOT EXISTS idx_groups_invite_code
  ON public.groups (upper(invite_code))
  WHERE invite_code IS NOT NULL;

-- 3. Group Members table
CREATE TABLE IF NOT EXISTS public.group_members (
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('creator', 'member')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_group_members_user ON public.group_members (user_id);

-- 4. Group Comments table (التنسيق بدون Realtime مدفوع)
CREATE TABLE IF NOT EXISTS public.group_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_group_comments_group_created
  ON public.group_comments (group_id, created_at ASC);

-- 5. Simple non-live Notifications table (for group edits / cancellations)
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  group_id uuid REFERENCES public.groups(id) ON DELETE SET NULL,
  title text NOT NULL,
  body text NOT NULL,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications (user_id, is_read, created_at DESC);

-- 6. Group Join Requests table (for open groups with join_mode = 'approval')
CREATE TABLE IF NOT EXISTS public.group_join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_join_requests_one_pending
  ON public.group_join_requests (group_id, user_id)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_join_requests_group_pending
  ON public.group_join_requests (group_id, created_at ASC)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_join_requests_user_pending
  ON public.group_join_requests (user_id, created_at DESC)
  WHERE status = 'pending';

-- 7. Post-Group Member Ratings table (5-star only, optional anonymous identity)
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
-- ============================================================================
-- Roba'eya (رباعية) — 002 RLS Policies, Business-Rule RPCs & Monthly Cleanup
-- ============================================================================

-- Helper function to avoid RLS recursion when checking group membership
-- Enforces p_user_id = auth.uid() so callers cannot probe other users' private memberships
CREATE OR REPLACE FUNCTION public.is_group_member(p_group_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
    AND p_user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.group_members gm
      WHERE gm.group_id = p_group_id
        AND gm.user_id = auth.uid()
    );
$$;

-- Helper: generate a readable 6-character uppercase invite code using pgcrypto
CREATE OR REPLACE FUNCTION public.generate_invite_code()
RETURNS text
LANGUAGE plpgsql
SET search_path = public, extensions
AS $$
DECLARE
  v_chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea := gen_random_bytes(6);
  v_code text := '';
  v_idx int;
  i int;
BEGIN
  FOR i IN 0..5 LOOP
    v_idx := (get_byte(v_bytes, i) % length(v_chars)) + 1;
    v_code := v_code || substr(v_chars, v_idx, 1);
  END LOOP;
  RETURN v_code;
END;
$$;

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_join_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.member_ratings ENABLE ROW LEVEL SECURITY;

-- Profiles policies
DROP POLICY IF EXISTS "profiles_select_authenticated" ON public.profiles;
CREATE POLICY "profiles_select_authenticated"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (true);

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

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Prevent authenticated/anon clients from directly forging their own completed_count or rating scores
-- (SECURITY DEFINER RPCs run as table owner and can increment them legitimately)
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

DROP TRIGGER IF EXISTS trg_protect_profile_completed_count ON public.profiles;
CREATE TRIGGER trg_protect_profile_completed_count
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_completed_count();

-- Groups policies
-- Public active groups are visible to anyone; private/past groups only to their members/creator.
DROP POLICY IF EXISTS "groups_select_policy" ON public.groups;
CREATE POLICY "groups_select_policy"
  ON public.groups FOR SELECT
  TO authenticated, anon
  USING (
    (visibility = 'public' AND status = 'active' AND event_date >= public.robaeya_today())
    OR (auth.uid() IS NOT NULL AND (creator_id = auth.uid() OR public.is_group_member(id, auth.uid())))
  );

-- Direct inserts/updates/deletes on groups are disabled; all mutations go through SECURITY DEFINER RPCs
DROP POLICY IF EXISTS "groups_update_creator" ON public.groups;

-- Group Members policies
DROP POLICY IF EXISTS "group_members_select_policy" ON public.group_members;
CREATE POLICY "group_members_select_policy"
  ON public.group_members FOR SELECT
  TO authenticated, anon
  USING (
    EXISTS (
      SELECT 1 FROM public.groups g
      WHERE g.id = group_id
        AND (
          (g.visibility = 'public' AND g.status = 'active' AND g.event_date >= public.robaeya_today())
          OR (auth.uid() IS NOT NULL AND (g.creator_id = auth.uid() OR public.is_group_member(g.id, auth.uid())))
        )
    )
  );

-- Group Comments policies (members only!)
DROP POLICY IF EXISTS "group_comments_select_members" ON public.group_comments;
CREATE POLICY "group_comments_select_members"
  ON public.group_comments FOR SELECT
  TO authenticated
  USING (public.is_group_member(group_id, auth.uid()));

DROP POLICY IF EXISTS "group_comments_insert_members" ON public.group_comments;
CREATE POLICY "group_comments_insert_members"
  ON public.group_comments FOR INSERT
  TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND public.is_group_member(group_id, auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.groups g
      WHERE g.id = group_id
        AND g.status = 'active'
        AND g.event_date >= public.robaeya_today()
    )
  );

DROP POLICY IF EXISTS "group_comments_delete_own_or_creator" ON public.group_comments;
CREATE POLICY "group_comments_delete_own_or_creator"
  ON public.group_comments FOR DELETE
  TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.groups g
      WHERE g.id = group_id AND g.creator_id = auth.uid()
    )
  );

-- Notifications policies (recipient only)
DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
CREATE POLICY "notifications_select_own"
  ON public.notifications FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "notifications_update_own" ON public.notifications;
CREATE POLICY "notifications_update_own"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Join Requests policies (requester or group creator only; all mutations go through SECURITY DEFINER RPCs)
DROP POLICY IF EXISTS "join_requests_select_policy" ON public.group_join_requests;
CREATE POLICY "join_requests_select_policy"
  ON public.group_join_requests FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.groups g
      WHERE g.id = group_id AND g.creator_id = auth.uid()
    )
  );

-- ============================================================================
-- Business Rule RPCs
-- ============================================================================

-- 1. Get the current user's active group ID (if any)
CREATE OR REPLACE FUNCTION public.get_my_active_group_id()
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT g.id
  FROM public.groups g
  JOIN public.group_members gm ON gm.group_id = g.id
  WHERE gm.user_id = auth.uid()
    AND g.status = 'active'
    AND g.event_date >= public.robaeya_today()
  ORDER BY g.event_date ASC
  LIMIT 1;
$$;

-- 1b. Get all active groups for the current user (up to 3 on different dates)
CREATE OR REPLACE FUNCTION public.get_my_active_groups()
RETURNS TABLE (
  id uuid,
  event_date date,
  prayer_time text,
  mosque_name text,
  mosque_address text,
  max_members smallint,
  visibility text,
  role text,
  member_count bigint
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT
    g.id,
    g.event_date,
    g.prayer_time,
    g.mosque_name,
    g.mosque_address,
    g.max_members,
    g.visibility,
    my_gm.role,
    (SELECT COUNT(*) FROM public.group_members gm2 WHERE gm2.group_id = g.id) AS member_count
  FROM public.groups g
  JOIN public.group_members my_gm
    ON my_gm.group_id = g.id AND my_gm.user_id = auth.uid()
  WHERE g.status = 'active'
    AND g.event_date >= public.robaeya_today()
  ORDER BY g.event_date ASC
  LIMIT 3;
$$;

-- 2. Create a Roba'eya group (enforces 1 active group per day, max 3 active groups total, max 5 members, dhuhr/asr, mosque required)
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

  -- Serialize concurrent requests for the same user
  PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text));

  -- Ensure profile exists (safety fallback for users created before trigger)
  INSERT INTO public.profiles (id, full_name)
  VALUES (v_user_id, 'مستخدم رباعية')
  ON CONFLICT (id) DO NOTHING;

  IF p_event_date < public.robaeya_today() THEN
    RAISE EXCEPTION 'يجب اختيار تاريخ اليوم أو تاريخ قادم.';
  END IF;

  -- Check 1 active group per day rule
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

  -- Check max 3 active groups/solos total across different days
  SELECT count(*) INTO v_active_count
  FROM public.groups g
  JOIN public.group_members gm ON gm.group_id = g.id
  WHERE gm.user_id = v_user_id
    AND g.status = 'active'
    AND g.event_date >= public.robaeya_today();

  IF v_active_count >= 3 THEN
    RAISE EXCEPTION 'وصلت للحد الأقصى وهو ٣ رباعيات نشطة في أيام مختلفة.';
  END IF;

  IF p_prayer_time NOT IN ('dhuhr', 'asr') THEN
    RAISE EXCEPTION 'ميعاد الصلاة يجب أن يكون الظهر أو العصر فقط.';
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

  -- Generate unique invite code for private groups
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
    creator_id,
    event_date,
    prayer_time,
    mosque_name,
    mosque_address,
    mosque_osm_id,
    mosque_lat,
    mosque_lng,
    location,
    max_members,
    visibility,
    join_mode,
    invite_code,
    description,
    status
  )
  VALUES (
    v_user_id,
    p_event_date,
    p_prayer_time,
    trim(p_mosque_name),
    NULLIF(trim(COALESCE(p_mosque_address, '')), ''),
    trim(p_mosque_osm_id),
    p_mosque_lat,
    p_mosque_lng,
    ST_SetSRID(ST_MakePoint(p_mosque_lng, p_mosque_lat), 4326)::geography,
    v_max_members,
    p_visibility,
    v_join_mode,
    v_invite_code,
    NULLIF(trim(COALESCE(p_description, '')), ''),
    'active'
  )
  RETURNING * INTO v_group;

  INSERT INTO public.group_members (group_id, user_id, role)
  VALUES (v_group.id, v_user_id, 'creator');

  -- Auto-close any pending join requests by this user on the same day (or all if now at 3 active)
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

-- 3. Join a Roba'eya group (by group_id for public groups, or by invite_code for private groups)
CREATE OR REPLACE FUNCTION public.join_robaeya_group(
  p_group_id uuid DEFAULT NULL,
  p_invite_code text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_target public.groups;
  v_same_day_group uuid;
  v_active_count int;
  v_member_count int;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً للانضمام إلى مجموعة.';
  END IF;

  IF p_group_id IS NULL AND trim(COALESCE(p_invite_code, '')) = '' THEN
    RAISE EXCEPTION 'يجب تحديد المجموعة أو إدخال كود الدعوة.';
  END IF;

  -- Lock per-user to enforce single active group rule
  PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text));

  -- Ensure profile exists
  INSERT INTO public.profiles (id, full_name)
  VALUES (v_user_id, 'مستخدم رباعية')
  ON CONFLICT (id) DO NOTHING;

  -- Locate and lock target group
  IF trim(COALESCE(p_invite_code, '')) <> '' THEN
    SELECT * INTO v_target
    FROM public.groups
    WHERE upper(invite_code) = upper(trim(p_invite_code))
    FOR UPDATE;

    IF v_target.id IS NULL THEN
      RAISE EXCEPTION 'كود الدعوة غير صحيح. تأكد من الكود وحاول مرة أخرى.';
    END IF;
  ELSE
    SELECT * INTO v_target
    FROM public.groups
    WHERE id = p_group_id
    FOR UPDATE;

    IF v_target.id IS NULL THEN
      RAISE EXCEPTION 'المجموعة غير موجودة.';
    END IF;

    IF v_target.visibility = 'solo' THEN
      RAISE EXCEPTION 'هذه رباعية فردية خاصة ولا يمكن الانضمام إليها.';
    END IF;

    IF v_target.visibility = 'private' THEN
      RAISE EXCEPTION 'هذه المجموعة مقفولة ولا يمكن الانضمام إليها إلا بكود الدعوة.';
    END IF;

    IF v_target.visibility = 'public' AND v_target.join_mode = 'approval' THEN
      RAISE EXCEPTION 'هذه المجموعة تتطلب موافقة منشئ المجموعة. يرجى إرسال طلب انضمام.';
    END IF;
  END IF;

  -- If user is already in this exact group, just return it
  IF EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = v_target.id AND user_id = v_user_id
  ) THEN
    RETURN v_target.id;
  END IF;

  -- Validate target group is still active
  IF v_target.status <> 'active' OR v_target.event_date < public.robaeya_today() THEN
    RAISE EXCEPTION 'هذه المجموعة منتهية أو تم إلغاؤها.';
  END IF;

  -- Enforce 1 active group per day rule
  SELECT g.id INTO v_same_day_group
  FROM public.groups g
  JOIN public.group_members gm ON gm.group_id = g.id
  WHERE gm.user_id = v_user_id
    AND g.status = 'active'
    AND g.event_date = v_target.event_date
  LIMIT 1;

  IF v_same_day_group IS NOT NULL THEN
    RAISE EXCEPTION 'أنت بالفعل عضو في مجموعة نشطة أخرى في نفس اليوم. يمكنك الانضمام لمجموعة في يوم مختلف.';
  END IF;

  -- Enforce max 3 active groups total across different days
  SELECT count(*) INTO v_active_count
  FROM public.groups g
  JOIN public.group_members gm ON gm.group_id = g.id
  WHERE gm.user_id = v_user_id
    AND g.status = 'active'
    AND g.event_date >= public.robaeya_today();

  IF v_active_count >= 3 THEN
    RAISE EXCEPTION 'وصلت للحد الأقصى وهو ٣ مجموعات نشطة في أيام مختلفة.';
  END IF;

  -- Enforce max_members (<= 5)
  SELECT count(*) INTO v_member_count
  FROM public.group_members
  WHERE group_id = v_target.id;

  IF v_member_count >= v_target.max_members THEN
    RAISE EXCEPTION 'اكتمل عدد أفراد هذه المجموعة.';
  END IF;

  INSERT INTO public.group_members (group_id, user_id, role)
  VALUES (v_target.id, v_user_id, 'member');

  -- Auto-close pending join requests for this user on the same day (or all if now at 3 active)
  UPDATE public.group_join_requests r
  SET status = 'cancelled', responded_at = now()
  FROM public.groups g
  WHERE r.group_id = g.id
    AND r.user_id = v_user_id
    AND r.status = 'pending'
    AND (g.event_date = v_target.event_date OR (v_active_count + 1) >= 3);

  -- If group is now full, auto-close remaining pending requests for this group
  IF (v_member_count + 1) >= v_target.max_members THEN
    UPDATE public.group_join_requests
    SET status = 'cancelled', responded_at = now()
    WHERE group_id = v_target.id
      AND status = 'pending';
  END IF;

  RETURN v_target.id;
END;
$$;

-- 4. Leave (for members) or Cancel (for creator)
CREATE OR REPLACE FUNCTION public.leave_or_cancel_group(p_group_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_creator_id uuid;
  v_status text;
  v_event_date date;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً.';
  END IF;

  SELECT creator_id, status, event_date INTO v_creator_id, v_status, v_event_date
  FROM public.groups
  WHERE id = p_group_id
  FOR UPDATE;

  IF v_creator_id IS NULL THEN
    RAISE EXCEPTION 'المجموعة غير موجودة.';
  END IF;

  IF v_status <> 'active' OR v_event_date < public.robaeya_today() THEN
    RAISE EXCEPTION 'لا يمكن إلغاء أو مغادرة مجموعة منتهية أو مكتملة.';
  END IF;

  IF v_creator_id = v_user_id THEN
    UPDATE public.groups
    SET status = 'cancelled'
    WHERE id = p_group_id;

    UPDATE public.group_join_requests
    SET status = 'cancelled', responded_at = now()
    WHERE group_id = p_group_id AND status = 'pending';

    INSERT INTO public.notifications (user_id, group_id, title, body)
    SELECT
      gm.user_id,
      p_group_id,
      'تم إلغاء المجموعة',
      'قام منشئ المجموعة بإلغاء مجموعة ' || g.mosque_name || '. يمكنك الآن الانضمام لمجموعة أخرى أو إنشاء مجموعة جديدة.'
    FROM public.group_members gm
    JOIN public.groups g ON g.id = gm.group_id
    WHERE gm.group_id = p_group_id
      AND gm.user_id <> v_user_id;

    RETURN 'cancelled';
  ELSE
    DELETE FROM public.group_members
    WHERE group_id = p_group_id AND user_id = v_user_id;
    RETURN 'left';
  END IF;
END;
$$;

-- 4b. Update group details (creator only; mosque & event_date are immutable)
DROP FUNCTION IF EXISTS public.update_robaeya_group(uuid, date, text, smallint, text, text);
CREATE OR REPLACE FUNCTION public.update_robaeya_group(
  p_group_id uuid,
  p_prayer_time text,
  p_max_members smallint,
  p_visibility text,
  p_description text DEFAULT NULL,
  p_join_mode text DEFAULT NULL
)
RETURNS public.groups
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_group public.groups;
  v_member_count int;
  v_invite_code text;
  v_join_mode text;
  v_attempts int := 0;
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
    RAISE EXCEPTION 'منشئ المجموعة فقط يمكنه تعديل بياناتها.';
  END IF;

  IF v_group.status <> 'active' OR v_group.event_date < public.robaeya_today() THEN
    RAISE EXCEPTION 'لا يمكن تعديل مجموعة منتهية أو ملغاة.';
  END IF;

  IF p_prayer_time NOT IN ('dhuhr', 'asr') THEN
    RAISE EXCEPTION 'ميعاد الصلاة يجب أن يكون الظهر أو العصر فقط.';
  END IF;

  IF v_group.visibility = 'solo' THEN
    UPDATE public.groups
    SET
      prayer_time = p_prayer_time,
      description = NULLIF(trim(COALESCE(p_description, '')), '')
    WHERE id = p_group_id
    RETURNING * INTO v_group;

    RETURN v_group;
  END IF;

  IF p_visibility NOT IN ('public', 'private') THEN
    RAISE EXCEPTION 'نوع المجموعة غير صالح.';
  END IF;

  SELECT count(*) INTO v_member_count
  FROM public.group_members
  WHERE group_id = p_group_id;

  IF p_max_members < GREATEST(2, v_member_count) OR p_max_members > 5 THEN
    RAISE EXCEPTION 'الحد الأقصى للأفراد يجب أن يكون بين % و ٥ أفراد.', GREATEST(2, v_member_count);
  END IF;

  IF p_visibility = 'public' THEN
    -- Clear invite_code when switching to public so old codes cannot be reused if switched back
    v_invite_code := NULL;
    v_join_mode := COALESCE(p_join_mode, v_group.join_mode, 'instant');
    IF v_join_mode NOT IN ('instant', 'approval') THEN
      RAISE EXCEPTION 'طريقة الانضمام غير صالحة.';
    END IF;
  ELSE
    v_join_mode := 'instant';
    v_invite_code := v_group.invite_code;
    IF v_invite_code IS NULL THEN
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
  END IF;

  UPDATE public.groups
  SET
    prayer_time = p_prayer_time,
    max_members = p_max_members,
    visibility = p_visibility,
    join_mode = v_join_mode,
    invite_code = v_invite_code,
    description = NULLIF(trim(COALESCE(p_description, '')), '')
  WHERE id = p_group_id
  RETURNING * INTO v_group;

  IF v_group.visibility <> 'public' THEN
    -- Clear pending join requests when switching away from public approval mode
    UPDATE public.group_join_requests
    SET status = 'cancelled', responded_at = now()
    WHERE group_id = p_group_id AND status = 'pending';
  ELSIF v_join_mode <> 'approval' OR v_member_count >= p_max_members THEN
    UPDATE public.group_join_requests
    SET status = 'cancelled', responded_at = now()
    WHERE group_id = p_group_id AND status = 'pending';
  END IF;

  -- Notify all other group members (simple non-live notification)
  INSERT INTO public.notifications (user_id, group_id, title, body)
  SELECT
    gm.user_id,
    p_group_id,
    'تحديث في مجموعة ' || v_group.mosque_name,
    'قام منشئ المجموعة بتعديل تفاصيل المجموعة (الصلاة: ' ||
    CASE WHEN p_prayer_time = 'dhuhr' THEN 'الظهر' ELSE 'العصر' END ||
    '، العدد الأقصى: ' || p_max_members::text || ').'
  FROM public.group_members gm
  WHERE gm.group_id = p_group_id
    AND gm.user_id <> v_user_id;

  RETURN v_group;
END;
$$;

-- 4c. Complete a group once (creator only): marks group completed, increments completed_count for all members, notifies members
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

  -- Auto-close any remaining pending join requests for this completed group
  UPDATE public.group_join_requests
  SET status = 'cancelled', responded_at = now()
  WHERE group_id = p_group_id AND status = 'pending';

  -- Increment trust score (+1) and notify members ONLY for group Roba'eyas (not solo)
  IF v_group.visibility <> 'solo' THEN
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
  END IF;

  RETURN v_updated_members;
END;
$$;

-- 4d. Submit a join request for an open group with join_mode = 'approval' (max 5 pending requests total)
CREATE OR REPLACE FUNCTION public.request_join_group(p_group_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_group public.groups;
  v_same_day_group uuid;
  v_active_count int;
  v_pending_count int;
  v_member_count int;
  v_requester_name text;
  v_request_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً لطلب الانضمام.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text));

  INSERT INTO public.profiles (id, full_name)
  VALUES (v_user_id, 'مستخدم رباعية')
  ON CONFLICT (id) DO NOTHING;

  SELECT * INTO v_group
  FROM public.groups
  WHERE id = p_group_id
  FOR UPDATE;

  IF v_group.id IS NULL THEN
    RAISE EXCEPTION 'المجموعة غير موجودة.';
  END IF;

  IF v_group.visibility <> 'public' OR v_group.join_mode <> 'approval' THEN
    RAISE EXCEPTION 'هذه المجموعة لا تستخدم نظام طلبات الانضمام.';
  END IF;

  IF v_group.status <> 'active' OR v_group.event_date < public.robaeya_today() THEN
    RAISE EXCEPTION 'هذه المجموعة منتهية أو تم إلغاؤها.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = p_group_id AND user_id = v_user_id
  ) THEN
    RAISE EXCEPTION 'أنت بالفعل عضو في هذه المجموعة.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.group_join_requests
    WHERE group_id = p_group_id AND user_id = v_user_id AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'لديك طلب انضمام معلّق بالفعل لهذه المجموعة.';
  END IF;

  SELECT g.id INTO v_same_day_group
  FROM public.groups g
  JOIN public.group_members gm ON gm.group_id = g.id
  WHERE gm.user_id = v_user_id
    AND g.status = 'active'
    AND g.event_date = v_group.event_date
  LIMIT 1;

  IF v_same_day_group IS NOT NULL THEN
    RAISE EXCEPTION 'لديك رباعية نشطة بالفعل في نفس هذا اليوم.';
  END IF;

  SELECT count(*) INTO v_active_count
  FROM public.groups g
  JOIN public.group_members gm ON gm.group_id = g.id
  WHERE gm.user_id = v_user_id
    AND g.status = 'active'
    AND g.event_date >= public.robaeya_today();

  IF v_active_count >= 3 THEN
    RAISE EXCEPTION 'وصلت للحد الأقصى وهو ٣ رباعيات نشطة في أيام مختلفة.';
  END IF;

  SELECT count(*) INTO v_member_count
  FROM public.group_members
  WHERE group_id = p_group_id;

  IF v_member_count >= v_group.max_members THEN
    RAISE EXCEPTION 'اكتمل عدد أفراد هذه المجموعة بالفعل.';
  END IF;

  -- Enforce max 5 active pending join requests per user across open approval-mode active groups
  SELECT count(*) INTO v_pending_count
  FROM public.group_join_requests r
  JOIN public.groups g ON g.id = r.group_id
  WHERE r.user_id = v_user_id
    AND r.status = 'pending'
    AND g.visibility = 'public'
    AND g.join_mode = 'approval'
    AND g.status = 'active'
    AND g.event_date >= public.robaeya_today();

  IF v_pending_count >= 5 THEN
    RAISE EXCEPTION 'وصلت للحد الأقصى وهو ٥ طلبات انضمام معلّقة. يمكنك إلغاء أحد طلباتك السابقة أولاً.';
  END IF;

  INSERT INTO public.group_join_requests (group_id, user_id, status)
  VALUES (p_group_id, v_user_id, 'pending')
  RETURNING id INTO v_request_id;

  SELECT COALESCE(full_name, 'مستخدم رباعية') INTO v_requester_name
  FROM public.profiles
  WHERE id = v_user_id;

  -- Notify group creator
  INSERT INTO public.notifications (user_id, group_id, title, body)
  VALUES (
    v_group.creator_id,
    p_group_id,
    'طلب انضمام جديد في ' || v_group.mosque_name,
    'طلب ' || v_requester_name || ' الانضمام إلى مجموعتك. يمكنك قبول أو رفض الطلب من صفحة المجموعة.'
  );

  RETURN v_request_id;
END;
$$;

-- 4e. Cancel own pending join request
CREATE OR REPLACE FUNCTION public.cancel_join_request(p_group_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_rows int := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً.';
  END IF;

  UPDATE public.group_join_requests
  SET status = 'cancelled', responded_at = now()
  WHERE group_id = p_group_id
    AND user_id = v_user_id
    AND status = 'pending';

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  RETURN v_rows > 0;
END;
$$;

-- 4f. Creator approves or rejects a pending join request
CREATE OR REPLACE FUNCTION public.respond_join_request(
  p_request_id uuid,
  p_decision text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_creator_id uuid := auth.uid();
  v_req public.group_join_requests;
  v_group public.groups;
  v_same_day_group uuid;
  v_active_count int;
  v_member_count int;
BEGIN
  IF v_creator_id IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً.';
  END IF;

  IF p_decision NOT IN ('approve', 'reject') THEN
    RAISE EXCEPTION 'قرار غير صالح.';
  END IF;

  -- Read requester & group IDs first without locking groups, then lock in consistent order (user -> group -> request) to avoid deadlocks
  SELECT user_id, group_id INTO v_req.user_id, v_req.group_id
  FROM public.group_join_requests
  WHERE id = p_request_id;

  IF v_req.user_id IS NULL THEN
    RAISE EXCEPTION 'طلب الانضمام غير موجود.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_req.user_id::text));

  SELECT * INTO v_group
  FROM public.groups
  WHERE id = v_req.group_id
  FOR UPDATE;

  IF v_group.id IS NULL OR v_group.creator_id <> v_creator_id THEN
    RAISE EXCEPTION 'منشئ المجموعة فقط يمكنه قبول أو رفض طلبات الانضمام.';
  END IF;

  SELECT * INTO v_req
  FROM public.group_join_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'تم التعامل مع هذا الطلب مسبقاً أو تم إلغاؤه.';
  END IF;

  IF v_group.status <> 'active' OR v_group.event_date < public.robaeya_today() THEN
    RAISE EXCEPTION 'هذه المجموعة منتهية أو مغلقة.';
  END IF;

  IF v_group.visibility <> 'public' OR v_group.join_mode <> 'approval' THEN
    UPDATE public.group_join_requests
    SET status = 'cancelled', responded_at = now()
    WHERE id = p_request_id;
    RAISE EXCEPTION 'هذه المجموعة لم تعد تستخدم نظام طلبات الانضمام.';
  END IF;

  IF p_decision = 'reject' THEN
    UPDATE public.group_join_requests
    SET status = 'rejected', responded_at = now()
    WHERE id = p_request_id;

    INSERT INTO public.notifications (user_id, group_id, title, body)
    VALUES (
      v_req.user_id,
      v_group.id,
      'تحديث حول طلب الانضمام في ' || v_group.mosque_name,
      'لم يتم قبول طلب انضمامك إلى المجموعة. يمكنك التقديم لمجموعات أخرى قريبة منك.'
    );

    RETURN 'rejected';
  END IF;

  -- Approve path: re-validate group capacity and requester's daily/3-active limits
  SELECT count(*) INTO v_member_count
  FROM public.group_members
  WHERE group_id = v_group.id;

  IF v_member_count >= v_group.max_members THEN
    RAISE EXCEPTION 'اكتمل عدد أفراد المجموعة بالفعل.';
  END IF;

  SELECT g.id INTO v_same_day_group
  FROM public.groups g
  JOIN public.group_members gm ON gm.group_id = g.id
  WHERE gm.user_id = v_req.user_id
    AND g.status = 'active'
    AND g.event_date = v_group.event_date
  LIMIT 1;

  IF v_same_day_group IS NOT NULL THEN
    UPDATE public.group_join_requests
    SET status = 'cancelled', responded_at = now()
    WHERE id = p_request_id;
    RAISE EXCEPTION 'انضم هذا المستخدم بالفعل إلى رباعية أخرى في نفس اليوم، وتم إغلاق طلبه تلقائياً.';
  END IF;

  SELECT count(*) INTO v_active_count
  FROM public.groups g
  JOIN public.group_members gm ON gm.group_id = g.id
  WHERE gm.user_id = v_req.user_id
    AND g.status = 'active'
    AND g.event_date >= public.robaeya_today();

  IF v_active_count >= 3 THEN
    UPDATE public.group_join_requests
    SET status = 'cancelled', responded_at = now()
    WHERE id = p_request_id;
    RAISE EXCEPTION 'وصل هذا المستخدم للحد الأقصى (٣ رباعيات نشطة)، وتم إغلاق طلبه تلقائياً.';
  END IF;

  INSERT INTO public.group_members (group_id, user_id, role)
  VALUES (v_group.id, v_req.user_id, 'member')
  ON CONFLICT DO NOTHING;

  UPDATE public.group_join_requests
  SET status = 'approved', responded_at = now()
  WHERE id = p_request_id;

  -- Auto-close all OTHER pending requests by this user on the same event_date (or all if now at 3 active)
  UPDATE public.group_join_requests r
  SET status = 'cancelled', responded_at = now()
  FROM public.groups g
  WHERE r.group_id = g.id
    AND r.user_id = v_req.user_id
    AND r.id <> p_request_id
    AND r.status = 'pending'
    AND (g.event_date = v_group.event_date OR (v_active_count + 1) >= 3);

  -- If group is now full, auto-close remaining pending requests for this group
  IF (v_member_count + 1) >= v_group.max_members THEN
    UPDATE public.group_join_requests
    SET status = 'cancelled', responded_at = now()
    WHERE group_id = v_group.id
      AND status = 'pending';
  END IF;

  -- Notify the accepted member
  INSERT INTO public.notifications (user_id, group_id, title, body)
  VALUES (
    v_req.user_id,
    v_group.id,
    'تم قبول انضمامك إلى مجموعة ' || v_group.mosque_name,
    'مبارك! وافق منشئ المجموعة على طلبك وأصبحت الآن عضواً في المجموعة. يمكنك متابعة التفاصيل والتنسيق مع الأعضاء.'
  );

  RETURN 'approved';
END;
$$;

-- 4g. Submit a 5-star rating for a fellow member after a group has finished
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

  IF p_rating IS NULL OR p_rating < 1 OR p_rating > 5 THEN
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

-- 4h. Fetch current user's submitted & received ratings for a group (hides rater identity when anonymous)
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

-- 4i. PII-safe phone accessors (replaces direct SELECT on profiles.phone)
CREATE OR REPLACE FUNCTION public.get_my_phone()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT phone FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.get_group_member_phones(p_group_id uuid)
RETURNS TABLE (user_id uuid, phone text)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT gm.user_id, p.phone
  FROM public.group_members gm
  JOIN public.profiles p ON p.id = gm.user_id
  WHERE gm.group_id = p_group_id
    AND auth.uid() IS NOT NULL
    AND public.is_group_member(p_group_id, auth.uid())
    AND p.phone IS NOT NULL;
$$;

-- 5. Nearby open active groups with available seats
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

-- 6. Monthly Cleanup: delete finished groups older than 30 days (cascades members & comments)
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

  RETURN v_deleted;
END;
$$;

-- 9. Permanent self-service account deletion (cleans up via ON DELETE CASCADE)
CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_group RECORD;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً.';
  END IF;

  FOR v_group IN
    SELECT id, mosque_name
    FROM public.groups
    WHERE creator_id = v_user_id
      AND visibility <> 'solo'
      AND status = 'active'
      AND event_date >= public.robaeya_today()
    FOR UPDATE
  LOOP
    INSERT INTO public.notifications (user_id, group_id, title, body)
    SELECT
      gm.user_id,
      NULL,
      'تم إلغاء مجموعة ' || v_group.mosque_name,
      'تم إلغاء هذه المجموعة لأن منشئها قام بحذف حسابه من التطبيق.'
    FROM public.group_members gm
    WHERE gm.group_id = v_group.id
      AND gm.user_id <> v_user_id;
  END LOOP;

  DELETE FROM auth.users WHERE id = v_user_id;

  RETURN FOUND;
END;
$$;

-- Schedule monthly cleanup on Supabase via pg_cron (1st of every month at 03:00 UTC)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    PERFORM cron.unschedule('robaeya_monthly_cleanup')
    WHERE EXISTS (
      SELECT 1 FROM cron.job WHERE jobname = 'robaeya_monthly_cleanup'
    );
    PERFORM cron.schedule(
      'robaeya_monthly_cleanup',
      '0 3 1 * *',
      'SELECT public.cleanup_expired_groups();'
    );
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron scheduling skipped: %', SQLERRM;
END;
$$;

-- Restrict profile SELECT so authenticated users cannot directly dump other users' phone numbers
REVOKE SELECT ON public.profiles FROM authenticated, anon;
GRANT SELECT (id, full_name, country_code, completed_count, rating_sum, rating_count, avatar_url, created_at) ON public.profiles TO authenticated;

-- Restrict notification updates strictly to the is_read column
REVOKE UPDATE ON public.notifications FROM authenticated;
GRANT UPDATE (is_read) ON public.notifications TO authenticated;

-- Restrict internal/cleanup functions from PUBLIC & anon
REVOKE ALL ON FUNCTION public.cleanup_expired_groups() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_expired_groups() TO service_role;

REVOKE ALL ON FUNCTION public.generate_invite_code() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_my_active_group_id() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_my_active_groups() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_robaeya_group(date, text, text, text, text, double precision, double precision, smallint, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.join_robaeya_group(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.leave_or_cancel_group(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_robaeya_group(uuid, text, smallint, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.complete_robaeya_group(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.request_join_group(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_join_request(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.respond_join_request(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_member_rating(uuid, uuid, smallint, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_group_my_ratings(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_my_phone() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_group_member_phones(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_my_account() FROM PUBLIC, anon;

-- Grants for client-callable RPCs
GRANT EXECUTE ON FUNCTION public.get_my_active_group_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_active_groups() TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_robaeya_group(date, text, text, text, text, double precision, double precision, smallint, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_robaeya_group(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.leave_or_cancel_group(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_robaeya_group(uuid, text, smallint, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_robaeya_group(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_join_group(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_join_request(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.respond_join_request(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_member_rating(uuid, uuid, smallint, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_group_my_ratings(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_phone() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_group_member_phones(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_nearby_groups(double precision, double precision, double precision) TO authenticated, anon;
-- ============================================================================
-- Roba'eya (رباعية) — 011 Time-Based Group Lifecycle & 48h Closing Window
-- 1. Groups start strictly at their scheduled time (Dhuhr 12:00 / Asr 15:30 Cairo),
--    independent of member count.
-- 2. Joining & join requests close immediately once start time is reached.
-- 3. After start time passes, creator receives a one-time reminder to close
--    the group within 48 hours.
-- 4. If not closed within 48 hours, group auto-transitions to 'cancelled'
--    (kept visible as cancelled, NOT counted in completed_count).
-- ============================================================================

ALTER TABLE public.groups
  ADD COLUMN IF NOT EXISTS close_reminder_sent_at timestamptz;

CREATE OR REPLACE FUNCTION public.robaeya_group_start_at(
  p_event_date date,
  p_prayer_time text
)
RETURNS timestamptz
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT (
    p_event_date + CASE WHEN p_prayer_time = 'asr' THEN TIME '15:30:00' ELSE TIME '12:00:00' END
  ) AT TIME ZONE 'Africa/Cairo';
$$;

-- Sync time-based lifecycle:
-- (a) Auto-cancel active groups past 48h from start time (without incrementing score)
-- (b) Send one-time closing reminder to creator for active groups whose start time passed
CREATE OR REPLACE FUNCTION public.sync_group_time_lifecycle()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group RECORD;
  v_affected integer := 0;
BEGIN
  -- 1. Auto-cancel groups that passed 48 hours after start time without closure
  FOR v_group IN
    SELECT id, creator_id, mosque_name
    FROM public.groups
    WHERE status = 'active'
      AND now() >= public.robaeya_group_start_at(event_date, prayer_time) + INTERVAL '48 hours'
    FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.groups
    SET status = 'cancelled'
    WHERE id = v_group.id;

    UPDATE public.group_join_requests
    SET status = 'cancelled', responded_at = now()
    WHERE group_id = v_group.id
      AND status = 'pending';

    INSERT INTO public.notifications (user_id, group_id, title, body)
    VALUES (
      v_group.creator_id,
      v_group.id,
      'تم إلغاء مجموعة ' || v_group.mosque_name || ' تلقائياً',
      'مرّت ٤٨ ساعة على موعد المجموعة دون تأكيد إتمامها، لذلك أُغلقت كملغاة ولن تُحتسب في رصيد الرباعيات.'
    );

    v_affected := v_affected + 1;
  END LOOP;

  -- 2. Send one-time reminder to creator for started groups still within the 48h window
  FOR v_group IN
    SELECT id, creator_id, mosque_name
    FROM public.groups
    WHERE status = 'active'
      AND close_reminder_sent_at IS NULL
      AND now() >= public.robaeya_group_start_at(event_date, prayer_time)
      AND now() < public.robaeya_group_start_at(event_date, prayer_time) + INTERVAL '48 hours'
    FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.groups
    SET close_reminder_sent_at = now()
    WHERE id = v_group.id;

    UPDATE public.group_join_requests
    SET status = 'cancelled', responded_at = now()
    WHERE group_id = v_group.id
      AND status = 'pending';

    INSERT INTO public.notifications (user_id, group_id, title, body)
    VALUES (
      v_group.creator_id,
      v_group.id,
      'تذكير بإغلاق مجموعة ' || v_group.mosque_name,
      'مرّ موعد مجموعتك. يرجى تأكيد إتمام الرباعية خلال ٤٨ ساعة حتى تُحتسب، وإلا ستُلغى تلقائياً دون احتساب.'
    );

    v_affected := v_affected + 1;
  END LOOP;

  RETURN v_affected;
END;
$$;

-- 1b. Update get_my_active_groups to include started groups within the 48h closing window
CREATE OR REPLACE FUNCTION public.get_my_active_groups()
RETURNS TABLE (
  id uuid,
  event_date date,
  prayer_time text,
  mosque_name text,
  mosque_address text,
  max_members smallint,
  visibility text,
  role text,
  member_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.sync_group_time_lifecycle();

  RETURN QUERY
  SELECT
    g.id,
    g.event_date,
    g.prayer_time,
    g.mosque_name,
    g.mosque_address,
    g.max_members,
    g.visibility,
    my_gm.role,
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

-- 2. Update create_robaeya_group: reject past prayer start time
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
  PERFORM public.sync_group_time_lifecycle();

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

-- 3. Update join_robaeya_group: block joining once group start time has passed
CREATE OR REPLACE FUNCTION public.join_robaeya_group(
  p_group_id uuid DEFAULT NULL,
  p_invite_code text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_target public.groups;
  v_same_day_group uuid;
  v_active_count int;
  v_member_count int;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً للانضمام إلى مجموعة.';
  END IF;

  IF p_group_id IS NULL AND trim(COALESCE(p_invite_code, '')) = '' THEN
    RAISE EXCEPTION 'يجب تحديد المجموعة أو إدخال كود الدعوة.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text));

  INSERT INTO public.profiles (id, full_name)
  VALUES (v_user_id, 'مستخدم رباعية')
  ON CONFLICT (id) DO NOTHING;

  IF trim(COALESCE(p_invite_code, '')) <> '' THEN
    SELECT * INTO v_target
    FROM public.groups
    WHERE upper(invite_code) = upper(trim(p_invite_code))
    FOR UPDATE;

    IF v_target.id IS NULL THEN
      RAISE EXCEPTION 'كود الدعوة غير صحيح. تأكد من الكود وحاول مرة أخرى.';
    END IF;
  ELSE
    SELECT * INTO v_target
    FROM public.groups
    WHERE id = p_group_id
    FOR UPDATE;

    IF v_target.id IS NULL THEN
      RAISE EXCEPTION 'المجموعة غير موجودة.';
    END IF;

    IF v_target.visibility = 'solo' THEN
      RAISE EXCEPTION 'هذه رباعية فردية خاصة ولا يمكن الانضمام إليها.';
    END IF;

    IF v_target.visibility = 'private' THEN
      RAISE EXCEPTION 'هذه المجموعة مقفولة ولا يمكن الانضمام إليها إلا بكود الدعوة.';
    END IF;

    IF v_target.visibility = 'public' AND v_target.join_mode = 'approval' THEN
      RAISE EXCEPTION 'هذه المجموعة تتطلب موافقة منشئ المجموعة. يرجى إرسال طلب انضمام.';
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = v_target.id AND user_id = v_user_id
  ) THEN
    RETURN v_target.id;
  END IF;

  IF v_target.status <> 'active' THEN
    RAISE EXCEPTION 'هذه المجموعة منتهية أو تم إلغاؤها.';
  END IF;

  IF now() >= public.robaeya_group_start_at(v_target.event_date, v_target.prayer_time) THEN
    RAISE EXCEPTION 'بدأ موعد هذه المجموعة بالفعل ولم يعد متاحاً الانضمام إليها.';
  END IF;

  SELECT g.id INTO v_same_day_group
  FROM public.groups g
  JOIN public.group_members gm ON gm.group_id = g.id
  WHERE gm.user_id = v_user_id
    AND g.status = 'active'
    AND g.event_date = v_target.event_date
  LIMIT 1;

  IF v_same_day_group IS NOT NULL THEN
    RAISE EXCEPTION 'أنت بالفعل عضو في مجموعة نشطة أخرى في نفس اليوم. يمكنك الانضمام لمجموعة في يوم مختلف.';
  END IF;

  SELECT count(*) INTO v_active_count
  FROM public.groups g
  JOIN public.group_members gm ON gm.group_id = g.id
  WHERE gm.user_id = v_user_id
    AND g.status = 'active'
    AND now() < public.robaeya_group_start_at(g.event_date, g.prayer_time);

  IF v_active_count >= 3 THEN
    RAISE EXCEPTION 'وصلت للحد الأقصى وهو ٣ مجموعات نشطة في أيام مختلفة.';
  END IF;

  SELECT count(*) INTO v_member_count
  FROM public.group_members
  WHERE group_id = v_target.id;

  IF v_member_count >= v_target.max_members THEN
    RAISE EXCEPTION 'اكتمل عدد أفراد هذه المجموعة.';
  END IF;

  INSERT INTO public.group_members (group_id, user_id, role)
  VALUES (v_target.id, v_user_id, 'member');

  UPDATE public.group_join_requests r
  SET status = 'cancelled', responded_at = now()
  FROM public.groups g
  WHERE r.group_id = g.id
    AND r.user_id = v_user_id
    AND r.status = 'pending'
    AND (g.event_date = v_target.event_date OR (v_active_count + 1) >= 3);

  IF (v_member_count + 1) >= v_target.max_members THEN
    UPDATE public.group_join_requests
    SET status = 'cancelled', responded_at = now()
    WHERE group_id = v_target.id
      AND status = 'pending';
  END IF;

  RETURN v_target.id;
END;
$$;

-- 4c. Update complete_robaeya_group: allow closing within 48h of start time, auto-cancel past 48h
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

  IF now() >= public.robaeya_group_start_at(v_group.event_date, v_group.prayer_time) + INTERVAL '48 hours' THEN
    UPDATE public.groups
    SET status = 'cancelled'
    WHERE id = p_group_id;

    UPDATE public.group_join_requests
    SET status = 'cancelled', responded_at = now()
    WHERE group_id = p_group_id AND status = 'pending';

    RAISE EXCEPTION 'انتهت مهلة الـ ٤٨ ساعة لإغلاق هذه المجموعة؛ تم إلغاؤها تلقائياً ولن تُحتسب في الرصيد.';
  END IF;

  UPDATE public.groups
  SET status = 'completed'
  WHERE id = p_group_id;

  UPDATE public.group_join_requests
  SET status = 'cancelled', responded_at = now()
  WHERE group_id = p_group_id AND status = 'pending';

  IF v_group.visibility <> 'solo' THEN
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
  END IF;

  RETURN v_updated_members;
END;
$$;

-- 4d. Update request_join_group: block once group start time has passed
CREATE OR REPLACE FUNCTION public.request_join_group(p_group_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_group public.groups;
  v_same_day_group uuid;
  v_active_count int;
  v_member_count int;
  v_pending_count int;
  v_requester_name text;
  v_request_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً لطلب الانضمام.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text));

  INSERT INTO public.profiles (id, full_name)
  VALUES (v_user_id, 'مستخدم رباعية')
  ON CONFLICT (id) DO NOTHING;

  SELECT * INTO v_group
  FROM public.groups
  WHERE id = p_group_id
  FOR UPDATE;

  IF v_group.id IS NULL THEN
    RAISE EXCEPTION 'المجموعة غير موجودة.';
  END IF;

  IF v_group.visibility <> 'public' OR v_group.join_mode <> 'approval' THEN
    RAISE EXCEPTION 'هذه المجموعة لا تستخدم نظام طلبات الانضمام.';
  END IF;

  IF v_group.status <> 'active' THEN
    RAISE EXCEPTION 'هذه المجموعة منتهية أو مغلقة.';
  END IF;

  IF now() >= public.robaeya_group_start_at(v_group.event_date, v_group.prayer_time) THEN
    RAISE EXCEPTION 'بدأ موعد هذه المجموعة بالفعل ولم يعد متاحاً الانضمام إليها.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = p_group_id AND user_id = v_user_id
  ) THEN
    RAISE EXCEPTION 'أنت عضو بالفعل في هذه المجموعة.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.group_join_requests
    WHERE group_id = p_group_id AND user_id = v_user_id AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'لديك طلب انضمام معلّق لهذه المجموعة بالفعل.';
  END IF;

  SELECT g.id INTO v_same_day_group
  FROM public.groups g
  JOIN public.group_members gm ON gm.group_id = g.id
  WHERE gm.user_id = v_user_id
    AND g.status = 'active'
    AND g.event_date = v_group.event_date
  LIMIT 1;

  IF v_same_day_group IS NOT NULL THEN
    RAISE EXCEPTION 'لديك رباعية نشطة بالفعل في نفس هذا اليوم.';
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

  SELECT count(*) INTO v_member_count
  FROM public.group_members
  WHERE group_id = p_group_id;

  IF v_member_count >= v_group.max_members THEN
    RAISE EXCEPTION 'اكتمل عدد أفراد هذه المجموعة بالفعل.';
  END IF;

  SELECT count(*) INTO v_pending_count
  FROM public.group_join_requests r
  JOIN public.groups g ON g.id = r.group_id
  WHERE r.user_id = v_user_id
    AND r.status = 'pending'
    AND g.visibility = 'public'
    AND g.join_mode = 'approval'
    AND g.status = 'active'
    AND now() < public.robaeya_group_start_at(g.event_date, g.prayer_time);

  IF v_pending_count >= 5 THEN
    RAISE EXCEPTION 'وصلت للحد الأقصى وهو ٥ طلبات انضمام معلّقة. يمكنك إلغاء أحد طلباتك السابقة أولاً.';
  END IF;

  INSERT INTO public.group_join_requests (group_id, user_id, status)
  VALUES (p_group_id, v_user_id, 'pending')
  RETURNING id INTO v_request_id;

  SELECT COALESCE(full_name, 'مستخدم رباعية') INTO v_requester_name
  FROM public.profiles
  WHERE id = v_user_id;

  INSERT INTO public.notifications (user_id, group_id, title, body)
  VALUES (
    v_group.creator_id,
    p_group_id,
    'طلب انضمام جديد في ' || v_group.mosque_name,
    'طلب ' || v_requester_name || ' الانضمام إلى مجموعتك. يمكنك قبول أو رفض الطلب من صفحة المجموعة.'
  );

  RETURN v_request_id;
END;
$$;

-- 4f. Update respond_join_request: block approving once start time has passed
CREATE OR REPLACE FUNCTION public.respond_join_request(
  p_request_id uuid,
  p_decision text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_creator_id uuid := auth.uid();
  v_req public.group_join_requests;
  v_group public.groups;
  v_same_day_group uuid;
  v_active_count int;
  v_member_count int;
BEGIN
  IF v_creator_id IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً.';
  END IF;

  IF p_decision NOT IN ('approve', 'reject') THEN
    RAISE EXCEPTION 'قرار غير صالح.';
  END IF;

  SELECT user_id, group_id INTO v_req.user_id, v_req.group_id
  FROM public.group_join_requests
  WHERE id = p_request_id;

  IF v_req.user_id IS NULL THEN
    RAISE EXCEPTION 'طلب الانضمام غير موجود.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_req.user_id::text));

  SELECT * INTO v_group
  FROM public.groups
  WHERE id = v_req.group_id
  FOR UPDATE;

  IF v_group.id IS NULL OR v_group.creator_id <> v_creator_id THEN
    RAISE EXCEPTION 'منشئ المجموعة فقط يمكنه قبول أو رفض طلبات الانضمام.';
  END IF;

  SELECT * INTO v_req
  FROM public.group_join_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'تم التعامل مع هذا الطلب مسبقاً أو تم إلغاؤه.';
  END IF;

  IF v_group.status <> 'active' THEN
    RAISE EXCEPTION 'هذه المجموعة منتهية أو مغلقة.';
  END IF;

  IF now() >= public.robaeya_group_start_at(v_group.event_date, v_group.prayer_time) THEN
    UPDATE public.group_join_requests
    SET status = 'cancelled', responded_at = now()
    WHERE group_id = v_group.id AND status = 'pending';
    RAISE EXCEPTION 'بدأ موعد هذه المجموعة بالفعل ولم يعد متاحاً قبول طلبات انضمام جديدة.';
  END IF;

  IF v_group.visibility <> 'public' OR v_group.join_mode <> 'approval' THEN
    UPDATE public.group_join_requests
    SET status = 'cancelled', responded_at = now()
    WHERE id = p_request_id;
    RAISE EXCEPTION 'هذه المجموعة لم تعد تستخدم نظام طلبات الانضمام.';
  END IF;

  IF p_decision = 'reject' THEN
    UPDATE public.group_join_requests
    SET status = 'rejected', responded_at = now()
    WHERE id = p_request_id;

    INSERT INTO public.notifications (user_id, group_id, title, body)
    VALUES (
      v_req.user_id,
      v_group.id,
      'تحديث حول طلب الانضمام في ' || v_group.mosque_name,
      'لم يتم قبول طلب انضمامك إلى المجموعة. يمكنك التقديم لمجموعات أخرى قريبة منك.'
    );

    RETURN 'rejected';
  END IF;

  SELECT count(*) INTO v_member_count
  FROM public.group_members
  WHERE group_id = v_group.id;

  IF v_member_count >= v_group.max_members THEN
    RAISE EXCEPTION 'اكتمل عدد أفراد المجموعة بالفعل.';
  END IF;

  SELECT g.id INTO v_same_day_group
  FROM public.groups g
  JOIN public.group_members gm ON gm.group_id = g.id
  WHERE gm.user_id = v_req.user_id
    AND g.status = 'active'
    AND g.event_date = v_group.event_date
  LIMIT 1;

  IF v_same_day_group IS NOT NULL THEN
    UPDATE public.group_join_requests
    SET status = 'cancelled', responded_at = now()
    WHERE id = p_request_id;
    RAISE EXCEPTION 'انضم هذا المستخدم بالفعل إلى رباعية أخرى في نفس اليوم، وتم إغلاق طلبه تلقائياً.';
  END IF;

  SELECT count(*) INTO v_active_count
  FROM public.groups g
  JOIN public.group_members gm ON gm.group_id = g.id
  WHERE gm.user_id = v_req.user_id
    AND g.status = 'active'
    AND now() < public.robaeya_group_start_at(g.event_date, g.prayer_time);

  IF v_active_count >= 3 THEN
    UPDATE public.group_join_requests
    SET status = 'cancelled', responded_at = now()
    WHERE id = p_request_id;
    RAISE EXCEPTION 'وصل هذا المستخدم للحد الأقصى (٣ رباعيات نشطة)، وتم إغلاق طلبه تلقائياً.';
  END IF;

  INSERT INTO public.group_members (group_id, user_id, role)
  VALUES (v_group.id, v_req.user_id, 'member')
  ON CONFLICT DO NOTHING;

  UPDATE public.group_join_requests
  SET status = 'approved', responded_at = now()
  WHERE id = p_request_id;

  UPDATE public.group_join_requests r
  SET status = 'cancelled', responded_at = now()
  FROM public.groups g
  WHERE r.group_id = g.id
    AND r.user_id = v_req.user_id
    AND r.id <> p_request_id
    AND r.status = 'pending'
    AND (g.event_date = v_group.event_date OR (v_active_count + 1) >= 3);

  IF (v_member_count + 1) >= v_group.max_members THEN
    UPDATE public.group_join_requests
    SET status = 'cancelled', responded_at = now()
    WHERE group_id = v_group.id
      AND status = 'pending';
  END IF;

  INSERT INTO public.notifications (user_id, group_id, title, body)
  VALUES (
    v_req.user_id,
    v_group.id,
    'تم قبول انضمامك في ' || v_group.mosque_name,
    'مبارك! وافق منشئ المجموعة على طلب انضمامك، وتم إغلاق باقي طلباتك لنفس اليوم تلقائياً.'
  );

  RETURN 'approved';
END;
$$;

-- 5. Update get_nearby_groups: hide groups whose start time has already passed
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
    AND now() < public.robaeya_group_start_at(g.event_date, g.prayer_time)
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

-- Schedule hourly lifecycle sync in pg_cron (reminders + 48h auto-cancellation)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    PERFORM cron.unschedule('robaeya_hourly_lifecycle')
    WHERE EXISTS (
      SELECT 1 FROM cron.job WHERE jobname = 'robaeya_hourly_lifecycle'
    );
    PERFORM cron.schedule(
      'robaeya_hourly_lifecycle',
      '0 * * * *',
      'SELECT public.sync_group_time_lifecycle();'
    );
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron hourly lifecycle scheduling skipped: %', SQLERRM;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_group_time_lifecycle() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_group_time_lifecycle() TO authenticated, service_role;
-- ============================================================================
-- Roba'eya (رباعية) — 012 Lifecycle Hardening & Parity Fixes
-- 1. Fix robaeya_group_start_at volatility: STABLE (AT TIME ZONE is STABLE).
-- 2. Add partial index on active groups for fast lifecycle sync.
-- 3. Scope sync_group_time_lifecycle(p_user_id) for interactive calls; keep
--    global sweep restricted to pg_cron / service_role.
-- 4. Fix update_robaeya_group, leave_or_cancel_group, submit_member_rating,
--    and group_comments_insert_members RLS to align with start_at & 48h window.
-- 5. Remove rolled-back UPDATE-before-RAISE in complete_robaeya_group and
--    respond_join_request (sync runs cleanly in its own call).
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_groups_active_schedule
  ON public.groups (event_date, prayer_time)
  WHERE status = 'active';

CREATE OR REPLACE FUNCTION public.robaeya_group_start_at(
  p_event_date date,
  p_prayer_time text
)
RETURNS timestamptz
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT (
    p_event_date + CASE WHEN p_prayer_time = 'asr' THEN TIME '15:30:00' ELSE TIME '12:00:00' END
  ) AT TIME ZONE 'Africa/Cairo';
$$;

-- User-scoped lifecycle sync (safe for authenticated callers; only touches groups where auth.uid() is creator/member)
CREATE OR REPLACE FUNCTION public.sync_my_group_time_lifecycle()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_group RECORD;
  v_affected integer := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN 0;
  END IF;

  FOR v_group IN
    SELECT DISTINCT g.id, g.creator_id, g.mosque_name
    FROM public.groups g
    JOIN public.group_members gm ON gm.group_id = g.id
    WHERE g.status = 'active'
      AND (g.creator_id = v_user_id OR gm.user_id = v_user_id)
      AND now() >= public.robaeya_group_start_at(g.event_date, g.prayer_time) + INTERVAL '48 hours'
    FOR UPDATE OF g SKIP LOCKED
  LOOP
    UPDATE public.groups SET status = 'cancelled' WHERE id = v_group.id;
    UPDATE public.group_join_requests
    SET status = 'cancelled', responded_at = now()
    WHERE group_id = v_group.id AND status = 'pending';

    INSERT INTO public.notifications (user_id, group_id, title, body)
    VALUES (
      v_group.creator_id,
      v_group.id,
      'تم إلغاء مجموعة ' || v_group.mosque_name || ' تلقائياً',
      'مرّت ٤٨ ساعة على موعد المجموعة دون تأكيد إتمامها، لذلك أُغلقت كملغاة ولن تُحتسب في رصيد الرباعيات.'
    );
    v_affected := v_affected + 1;
  END LOOP;

  FOR v_group IN
    SELECT g.id, g.creator_id, g.mosque_name
    FROM public.groups g
    WHERE g.status = 'active'
      AND g.creator_id = v_user_id
      AND g.close_reminder_sent_at IS NULL
      AND now() >= public.robaeya_group_start_at(g.event_date, g.prayer_time)
      AND now() < public.robaeya_group_start_at(g.event_date, g.prayer_time) + INTERVAL '48 hours'
    FOR UPDATE OF g SKIP LOCKED
  LOOP
    UPDATE public.groups SET close_reminder_sent_at = now() WHERE id = v_group.id;
    UPDATE public.group_join_requests
    SET status = 'cancelled', responded_at = now()
    WHERE group_id = v_group.id AND status = 'pending';

    INSERT INTO public.notifications (user_id, group_id, title, body)
    VALUES (
      v_group.creator_id,
      v_group.id,
      'تذكير بإغلاق مجموعة ' || v_group.mosque_name,
      'مرّ موعد مجموعتك. يرجى تأكيد إتمام الرباعية خلال ٤٨ ساعة حتى تُحتسب، وإلا ستُلغى تلقائياً دون احتساب.'
    );
    v_affected := v_affected + 1;
  END LOOP;

  RETURN v_affected;
END;
$$;

-- Restrict global sweeper to service_role / pg_cron only; grant user-scoped sweeper to authenticated
REVOKE ALL ON FUNCTION public.sync_group_time_lifecycle() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sync_group_time_lifecycle() TO service_role;

REVOKE ALL ON FUNCTION public.sync_my_group_time_lifecycle() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_my_group_time_lifecycle() TO authenticated;

-- Update get_my_active_groups to call user-scoped sync
CREATE OR REPLACE FUNCTION public.get_my_active_groups()
RETURNS TABLE (
  id uuid, event_date date, prayer_time text, mosque_name text,
  mosque_address text, max_members smallint, visibility text, role text, member_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.sync_my_group_time_lifecycle();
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

-- Update leave_or_cancel_group:
-- Creator can cancel up to 48h after start time; members can only leave BEFORE start time.
CREATE OR REPLACE FUNCTION public.leave_or_cancel_group(p_group_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_group public.groups;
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

  IF v_group.status <> 'active'
     OR now() >= public.robaeya_group_start_at(v_group.event_date, v_group.prayer_time) + INTERVAL '48 hours' THEN
    RAISE EXCEPTION 'لا يمكن إلغاء أو مغادرة مجموعة منتهية أو مكتملة.';
  END IF;

  IF v_group.creator_id = v_user_id THEN
    UPDATE public.groups
    SET status = 'cancelled'
    WHERE id = p_group_id;

    UPDATE public.group_join_requests
    SET status = 'cancelled', responded_at = now()
    WHERE group_id = p_group_id AND status = 'pending';

    INSERT INTO public.notifications (user_id, group_id, title, body)
    SELECT
      gm.user_id,
      p_group_id,
      'تم إلغاء المجموعة',
      'قام منشئ المجموعة بإلغاء مجموعة ' || v_group.mosque_name || '. يمكنك الآن الانضمام لمجموعة أخرى أو إنشاء مجموعة جديدة.'
    FROM public.group_members gm
    WHERE gm.group_id = p_group_id
      AND gm.user_id <> v_user_id;

    RETURN 'cancelled';
  ELSE
    IF now() >= public.robaeya_group_start_at(v_group.event_date, v_group.prayer_time) THEN
      RAISE EXCEPTION 'بدأ موعد المجموعة بالفعل ولا يمكن مغادرتها الآن.';
    END IF;

    DELETE FROM public.group_members
    WHERE group_id = p_group_id AND user_id = v_user_id;
    RETURN 'left';
  END IF;
END;
$$;

-- Update update_robaeya_group: only editable BEFORE start time, and cannot switch to a past prayer time
CREATE OR REPLACE FUNCTION public.update_robaeya_group(
  p_group_id uuid,
  p_prayer_time text,
  p_max_members smallint,
  p_visibility text,
  p_description text DEFAULT NULL,
  p_join_mode text DEFAULT NULL
)
RETURNS public.groups
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_group public.groups;
  v_member_count int;
  v_invite_code text;
  v_join_mode text;
  v_attempts int := 0;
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
    RAISE EXCEPTION 'منشئ المجموعة فقط يمكنه تعديل بياناتها.';
  END IF;

  IF v_group.status <> 'active' THEN
    RAISE EXCEPTION 'لا يمكن تعديل مجموعة منتهية أو ملغاة.';
  END IF;

  IF now() >= public.robaeya_group_start_at(v_group.event_date, v_group.prayer_time) THEN
    RAISE EXCEPTION 'بدأ موعد المجموعة بالفعل ولا يمكن تعديل بياناتها.';
  END IF;

  IF p_prayer_time NOT IN ('dhuhr', 'asr') THEN
    RAISE EXCEPTION 'ميعاد الصلاة يجب أن يكون الظهر أو العصر فقط.';
  END IF;

  IF now() >= public.robaeya_group_start_at(v_group.event_date, p_prayer_time) THEN
    RAISE EXCEPTION 'فات موعد هذه الصلاة اليوم. اختر وقت صلاة قادم.';
  END IF;

  IF v_group.visibility = 'solo' THEN
    UPDATE public.groups
    SET
      prayer_time = p_prayer_time,
      description = NULLIF(trim(COALESCE(p_description, '')), '')
    WHERE id = p_group_id
    RETURNING * INTO v_group;
    RETURN v_group;
  END IF;

  IF p_visibility NOT IN ('public', 'private') THEN
    RAISE EXCEPTION 'نوع المجموعة غير صالح.';
  END IF;

  IF p_max_members < 2 OR p_max_members > 5 THEN
    RAISE EXCEPTION 'عدد أفراد المجموعة يجب أن يكون بين ٢ و ٥ أفراد.';
  END IF;

  SELECT count(*) INTO v_member_count
  FROM public.group_members
  WHERE group_id = p_group_id;

  IF p_max_members < v_member_count THEN
    RAISE EXCEPTION 'لا يمكن تقليل الحد الأقصى عن عدد الأعضاء الحاليين (%).', v_member_count;
  END IF;

  v_invite_code := v_group.invite_code;
  IF p_visibility = 'private' AND v_invite_code IS NULL THEN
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
  ELSIF p_visibility = 'public' THEN
    v_invite_code := NULL;
  END IF;

  IF p_visibility = 'public' THEN
    v_join_mode := COALESCE(p_join_mode, v_group.join_mode, 'instant');
    IF v_join_mode NOT IN ('instant', 'approval') THEN
      RAISE EXCEPTION 'طريقة الانضمام غير صالحة.';
    END IF;
  ELSE
    v_join_mode := 'instant';
  END IF;

  UPDATE public.groups
  SET
    prayer_time = p_prayer_time,
    max_members = p_max_members,
    visibility = p_visibility,
    join_mode = v_join_mode,
    invite_code = v_invite_code,
    description = NULLIF(trim(COALESCE(p_description, '')), '')
  WHERE id = p_group_id
  RETURNING * INTO v_group;

  IF p_visibility <> 'public' OR v_join_mode <> 'approval' THEN
    UPDATE public.group_join_requests
    SET status = 'cancelled', responded_at = now()
    WHERE group_id = p_group_id AND status = 'pending';
  END IF;

  INSERT INTO public.notifications (user_id, group_id, title, body)
  SELECT
    gm.user_id,
    p_group_id,
    'تحديث في مجموعة ' || v_group.mosque_name,
    'قام منشئ المجموعة بتعديل تفاصيل المجموعة (الصلاة: ' ||
    CASE WHEN p_prayer_time = 'dhuhr' THEN 'الظهر' ELSE 'العصر' END ||
    '، العدد الأقصى: ' || p_max_members::text || ').'
  FROM public.group_members gm
  WHERE gm.group_id = p_group_id
    AND gm.user_id <> v_user_id;

  RETURN v_group;
END;
$$;

-- Update complete_robaeya_group: clean exception without rolled-back UPDATE claim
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
  IF v_user_id IS NULL THEN RAISE EXCEPTION 'يجب تسجيل الدخول أولاً.'; END IF;
  SELECT * INTO v_group FROM public.groups WHERE id = p_group_id FOR UPDATE;
  IF v_group.id IS NULL THEN RAISE EXCEPTION 'المجموعة غير موجودة.'; END IF;
  IF v_group.creator_id <> v_user_id THEN RAISE EXCEPTION 'منشئ المجموعة فقط يمكنه تأكيد إتمام الرباعية.'; END IF;
  IF v_group.status <> 'active' THEN RAISE EXCEPTION 'هذه المجموعة مغلقة أو مكتملة بالفعل.'; END IF;

  IF now() >= public.robaeya_group_start_at(v_group.event_date, v_group.prayer_time) + INTERVAL '48 hours' THEN
    RAISE EXCEPTION 'انتهت مهلة الـ ٤٨ ساعة لإغلاق هذه المجموعة ولن تُحتسب في الرصيد.';
  END IF;

  UPDATE public.groups SET status = 'completed' WHERE id = p_group_id;
  UPDATE public.group_join_requests SET status = 'cancelled', responded_at = now() WHERE group_id = p_group_id AND status = 'pending';

  IF v_group.visibility <> 'solo' THEN
    UPDATE public.profiles p SET completed_count = p.completed_count + 1
    FROM public.group_members gm WHERE gm.group_id = p_group_id AND gm.user_id = p.id;
    GET DIAGNOSTICS v_updated_members = ROW_COUNT;

    INSERT INTO public.notifications (user_id, group_id, title, body)
    SELECT gm.user_id, p_group_id, 'تقبّل الله! تم إتمام رباعية ' || v_group.mosque_name,
      'تم تأكيد إتمام أعمال الرباعية وإغلاق المجموعة، وتمت إضافة +١ إلى رصيد رباعياتك.'
    FROM public.group_members gm WHERE gm.group_id = p_group_id AND gm.user_id <> v_user_id;
  END IF;

  RETURN v_updated_members;
END;
$$;

-- Update submit_member_rating: allow ratings ONLY when status = 'completed' (never on unclosed/auto-cancelled groups)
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
  IF v_rater_id IS NULL THEN RAISE EXCEPTION 'يجب تسجيل الدخول أولاً لتقييم الأعضاء.'; END IF;
  IF p_ratee_id IS NULL OR p_ratee_id = v_rater_id THEN RAISE EXCEPTION 'لا يمكنك تقييم نفسك.'; END IF;
  IF p_rating IS NULL OR p_rating < 1 OR p_rating > 5 THEN RAISE EXCEPTION 'التقييم يجب أن يكون من ١ إلى ٥ نجوم.'; END IF;

  SELECT * INTO v_group FROM public.groups WHERE id = p_group_id;
  IF v_group.id IS NULL THEN RAISE EXCEPTION 'المجموعة غير موجودة.'; END IF;
  IF v_group.visibility = 'solo' THEN RAISE EXCEPTION 'لا يوجد تقييم للرباعيات الفردية.'; END IF;
  IF v_group.status <> 'completed' THEN
    RAISE EXCEPTION 'يمكن تقييم الأعضاء بعد تأكيد إتمام المجموعة فقط.';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.group_members WHERE group_id = p_group_id AND user_id = v_rater_id) THEN
    RAISE EXCEPTION 'أعضاء المجموعة فقط يمكنهم تقييم بعضهم.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.group_members WHERE group_id = p_group_id AND user_id = p_ratee_id) THEN
    RAISE EXCEPTION 'الشخص المحدد ليس عضواً في هذه المجموعة.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.member_ratings WHERE group_id = p_group_id AND rater_id = v_rater_id AND ratee_id = p_ratee_id) THEN
    RAISE EXCEPTION 'لقد قمت بتقييم هذا العضو في هذه المجموعة بالفعل.';
  END IF;

  INSERT INTO public.member_ratings (group_id, rater_id, ratee_id, rating, is_anonymous)
  VALUES (p_group_id, v_rater_id, p_ratee_id, p_rating, COALESCE(p_is_anonymous, false))
  RETURNING id INTO v_rating_id;

  UPDATE public.profiles
  SET rating_sum = rating_sum + p_rating, rating_count = rating_count + 1
  WHERE id = p_ratee_id;

  SELECT COALESCE(full_name, 'أحد أعضاء المجموعة') INTO v_rater_name
  FROM public.profiles WHERE id = v_rater_id;

  INSERT INTO public.notifications (user_id, group_id, title, body)
  VALUES (
    p_ratee_id,
    p_group_id,
    'تقييم جديد في ' || v_group.mosque_name,
    CASE
      WHEN COALESCE(p_is_anonymous, false) THEN
        'حصلت على تقييم ' || p_rating::text || ' من ٥ نجوم من عضو مجهول الهوية.'
      ELSE
        'قيّمك ' || v_rater_name || ' بـ ' || p_rating::text || ' من ٥ نجوم.'
    END
  );

  RETURN v_rating_id;
END;
$$;

-- Update group_comments_insert_members RLS so members can comment during the 48h closing window too
DROP POLICY IF EXISTS "group_comments_insert_members" ON public.group_comments;
CREATE POLICY "group_comments_insert_members"
  ON public.group_comments FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND public.is_group_member(group_id, auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.groups g
      WHERE g.id = group_id
        AND g.status = 'active'
        AND now() < public.robaeya_group_start_at(g.event_date, g.prayer_time) + INTERVAL '48 hours'
    )
  );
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
