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
