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
