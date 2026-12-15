-- ============================================================================
-- Roba'eya (رباعية) — 005 Solo Roba'eya Mode (Incremental)
-- Safe to run on an existing Robaeya Supabase database
-- ============================================================================

ALTER TABLE public.groups
  DROP CONSTRAINT IF EXISTS groups_max_members_check;
ALTER TABLE public.groups
  ADD CONSTRAINT groups_max_members_check CHECK (max_members BETWEEN 1 AND 5);

ALTER TABLE public.groups
  DROP CONSTRAINT IF EXISTS groups_visibility_check;
ALTER TABLE public.groups
  ADD CONSTRAINT groups_visibility_check CHECK (visibility IN ('public', 'private', 'solo'));

ALTER TABLE public.groups
  DROP CONSTRAINT IF EXISTS groups_visibility_members_check;
ALTER TABLE public.groups
  ADD CONSTRAINT groups_visibility_members_check CHECK (
    (visibility = 'solo' AND max_members = 1 AND invite_code IS NULL)
    OR (visibility IN ('public', 'private') AND max_members BETWEEN 2 AND 5)
  );

-- Update create_robaeya_group to support visibility = 'solo' (max_members = 1, shared daily/3-total limits)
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
  p_description text DEFAULT NULL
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
  v_invite_code text := NULL;
  v_group public.groups;
  v_attempts int := 0;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'يجب تسجيل الدخول أولاً لإنشاء مجموعة.';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text));

  INSERT INTO public.profiles (id, full_name)
  VALUES (v_user_id, 'مستخدم رباعية')
  ON CONFLICT (id) DO NOTHING;

  IF p_event_date < public.robaeya_today() THEN
    RAISE EXCEPTION 'يجب اختيار تاريخ اليوم أو تاريخ قادم.';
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
  ELSE
    IF p_max_members < 2 OR p_max_members > 5 THEN
      RAISE EXCEPTION 'عدد أفراد المجموعة يجب أن يكون بين ٢ و ٥ أفراد.';
    END IF;
    v_max_members := p_max_members;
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
    creator_id, event_date, prayer_time,
    mosque_name, mosque_address, mosque_osm_id,
    mosque_lat, mosque_lng, location,
    max_members, visibility, invite_code, description
  )
  VALUES (
    v_user_id, p_event_date, p_prayer_time,
    trim(p_mosque_name), NULLIF(trim(COALESCE(p_mosque_address, '')), ''), trim(p_mosque_osm_id),
    p_mosque_lat, p_mosque_lng,
    ST_SetSRID(ST_MakePoint(p_mosque_lng, p_mosque_lat), 4326)::geography,
    v_max_members, p_visibility, v_invite_code, NULLIF(trim(COALESCE(p_description, '')), '')
  )
  RETURNING * INTO v_group;

  INSERT INTO public.group_members (group_id, user_id, role)
  VALUES (v_group.id, v_user_id, 'creator');

  RETURN v_group;
END;
$$;

-- Update join_robaeya_group to explicitly reject solo Roba'eyas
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

  PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text));

  INSERT INTO public.profiles (id, full_name)
  VALUES (v_user_id, 'مستخدم رباعية')
  ON CONFLICT (id) DO NOTHING;

  IF p_group_id IS NULL AND NULLIF(trim(COALESCE(p_invite_code, '')), '') IS NULL THEN
    RAISE EXCEPTION 'يرجى تحديد المجموعة أو إدخال كود الدعوة.';
  END IF;

  IF NULLIF(trim(COALESCE(p_invite_code, '')), '') IS NOT NULL THEN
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
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = v_target.id AND user_id = v_user_id
  ) THEN
    RETURN v_target.id;
  END IF;

  IF v_target.status <> 'active' OR v_target.event_date < public.robaeya_today() THEN
    RAISE EXCEPTION 'هذه المجموعة منتهية أو تم إلغاؤها.';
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
    AND g.event_date >= public.robaeya_today();

  IF v_active_count >= 3 THEN
    RAISE EXCEPTION 'وصلت للحد الأقصى وهو ٣ مجموعات نشطة في أيام مختلفة.';
  END IF;

  SELECT count(*) INTO v_member_count
  FROM public.group_members
  WHERE group_id = v_target.id;

  IF v_member_count >= v_target.max_members THEN
    RAISE EXCEPTION 'عذراً، اكتمل عدد أفراد هذه المجموعة بالفعل.';
  END IF;

  INSERT INTO public.group_members (group_id, user_id, role)
  VALUES (v_target.id, v_user_id, 'member');

  RETURN v_target.id;
END;
$$;

-- Update update_robaeya_group to allow prayer & notes edits on solo Roba'eyas
CREATE OR REPLACE FUNCTION public.update_robaeya_group(
  p_group_id uuid,
  p_prayer_time text,
  p_max_members smallint,
  p_visibility text,
  p_description text DEFAULT NULL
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
    v_invite_code := NULL;
  ELSE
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
    invite_code = v_invite_code,
    description = NULLIF(trim(COALESCE(p_description, '')), '')
  WHERE id = p_group_id
  RETURNING * INTO v_group;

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

-- Update complete_robaeya_group: increment trust score ONLY for group Roba'eyas (not solo)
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
