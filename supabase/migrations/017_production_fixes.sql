-- ============================================================================
-- Migration 017: Live Production Fixes
-- 1. Fix `sync_my_group_time_lifecycle()` PostgreSQL error:
--    `FOR UPDATE is not allowed with DISTINCT clause` (replace JOIN+DISTINCT with EXISTS).
-- 2. Add `get_public_completed_groups_count()` SECURITY DEFINER STABLE RPC
--    so the ISR homepage displays the true completed-groups count under anon RLS.
-- ============================================================================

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
    SELECT g.id, g.creator_id, g.mosque_name
    FROM public.groups g
    WHERE g.status = 'active'
      AND (
        g.creator_id = v_user_id
        OR EXISTS (
          SELECT 1
          FROM public.group_members gm
          WHERE gm.group_id = g.id
            AND gm.user_id = v_user_id
        )
      )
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

REVOKE ALL ON FUNCTION public.sync_my_group_time_lifecycle() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_my_group_time_lifecycle() TO authenticated;

-- Public completed-groups count for homepage impact bar (anon-safe, zero PII)
CREATE OR REPLACE FUNCTION public.get_public_completed_groups_count()
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*)
  FROM public.groups
  WHERE visibility = 'public'
    AND status = 'completed';
$$;

REVOKE ALL ON FUNCTION public.get_public_completed_groups_count() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_completed_groups_count() TO anon, authenticated;
