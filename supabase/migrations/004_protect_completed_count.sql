-- ============================================================================
-- Roba'eya (رباعية) — 004 Protect Profile Trust Score Against Direct Tampering
-- Safe to run on an existing Robaeya Supabase database
-- ============================================================================

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id AND completed_count = 0);

CREATE OR REPLACE FUNCTION public.protect_profile_completed_count()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.completed_count IS DISTINCT FROM OLD.completed_count
     AND current_user IN ('authenticated', 'anon') THEN
    NEW.completed_count := OLD.completed_count;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_completed_count ON public.profiles;
CREATE TRIGGER trg_protect_profile_completed_count
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_completed_count();
