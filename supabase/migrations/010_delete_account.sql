-- ============================================================================
-- Roba'eya (رباعية) — 010 Permanent Account Deletion RPC
-- Allows an authenticated user to permanently delete their own account & data
-- (required for privacy compliance and App Store / Google Play guidelines).
-- ============================================================================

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

  -- Notify other members of any active non-solo groups created by this user
  -- before cascading deletion removes the groups.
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

  -- Delete the auth user; ON DELETE CASCADE cleans up profiles, groups,
  -- group_members, group_comments, notifications, group_join_requests, and member_ratings.
  DELETE FROM auth.users WHERE id = v_user_id;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_my_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;
