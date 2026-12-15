-- ============================================================================
-- Roba'eya (رباعية) — 009 PII Phone Protection & Join-Request/Leave Hardening
-- Safe to run on an existing Robaeya Supabase database
-- ============================================================================

-- 1. Restrict direct SELECT on profiles.phone so authenticated users cannot dump other users' phone numbers
REVOKE SELECT ON public.profiles FROM authenticated, anon;
GRANT SELECT (id, full_name, country_code, completed_count, rating_sum, rating_count, avatar_url, created_at)
  ON public.profiles TO authenticated;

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

REVOKE ALL ON FUNCTION public.get_my_phone() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_group_member_phones(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_phone() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_group_member_phones(uuid) TO authenticated;

-- 2. Harden leave_or_cancel_group: block leaving/cancelling finished groups & auto-cancel pending join requests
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

-- 3. Auto-cancel pending requests when completing a group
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

-- 4. Fix lock ordering & visibility/join_mode verification in respond_join_request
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
    RAISE EXCEPTION 'انضم هذا المستخدم بالفعل إلى رباعية أخرى في نفس اليوم.';
  END IF;

  SELECT count(*) INTO v_active_count
  FROM public.groups g
  JOIN public.group_members gm ON gm.group_id = g.id
  WHERE gm.user_id = v_req.user_id
    AND g.status = 'active'
    AND g.event_date >= public.robaeya_today();

  IF v_active_count >= 3 THEN
    RAISE EXCEPTION 'وصل هذا المستخدم للحد الأقصى (٣ رباعيات نشطة).';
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
    'تم قبول انضمامك إلى مجموعة ' || v_group.mosque_name,
    'مبارك! وافق منشئ المجموعة على طلبك وأصبحت الآن عضواً في المجموعة. يمكنك متابعة التفاصيل والتنسيق مع الأعضاء.'
  );

  RETURN 'approved';
END;
$$;
