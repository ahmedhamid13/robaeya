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
