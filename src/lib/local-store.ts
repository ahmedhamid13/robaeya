import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type {
  AppNotification,
  GroupCommentWithProfile,
  GroupJoinRequestWithProfile,
  GroupMemberWithProfile,
  GroupMySubmittedRating,
  GroupReceivedRating,
  GroupVisibility,
  JoinMode,
  JoinRequestStatus,
  MyJoinRequestItem,
  NearbyGroupItem,
  PrayerTime,
  Profile,
  RobaeyaGroup,
  FeedbackCategory,
  UserFeedbackItem,
} from "@/types/database";
import {
  formatPrayerTime,
  getCairoDateOffsetISO,
  getCairoTodayISO,
  getGroupLifecycleInfo,
  haversineKm,
  isGroupDateActive,
  isGroupOpenForJoining,
} from "@/lib/format";
import { validateAndFormatMobilePhone } from "@/lib/countries";

export const LOCAL_SESSION_COOKIE = "robaeya_local_uid";

interface LocalUserRecord extends Profile {
  email: string;
  password: string | null;
}

interface LocalMemberRecord {
  group_id: string;
  user_id: string;
  role: "creator" | "member";
  joined_at: string;
}

interface LocalCommentRecord {
  id: string;
  group_id: string;
  user_id: string;
  body: string;
  created_at: string;
}

interface LocalJoinRequestRecord {
  id: string;
  group_id: string;
  user_id: string;
  status: JoinRequestStatus;
  created_at: string;
  responded_at: string | null;
}

interface LocalRatingRecord {
  id: string;
  group_id: string;
  rater_id: string;
  ratee_id: string;
  rating: number;
  is_anonymous: boolean;
  created_at: string;
}

interface LocalResetTokenRecord {
  token: string;
  user_id: string;
  expires_at: string;
}

interface LocalAnalyticsEventRecord {
  event_name: string;
  path: string;
  referrer: string | null;
  utm_source: string | null;
  device_type: string;
  is_pwa: boolean;
  session_id: string | null;
  user_id: string | null;
  meta: Record<string, unknown>;
  created_at: string;
}

interface LocalDatabase {
  users: LocalUserRecord[];
  groups: RobaeyaGroup[];
  members: LocalMemberRecord[];
  comments: LocalCommentRecord[];
  notifications?: AppNotification[];
  joinRequests?: LocalJoinRequestRecord[];
  ratings?: LocalRatingRecord[];
  resetTokens?: LocalResetTokenRecord[];
  analyticsEvents?: LocalAnalyticsEventRecord[];
  feedback?: (UserFeedbackItem & { user_id: string })[];
}

const DATA_DIR = path.resolve(process.cwd(), ".local-data");
const DATA_FILE = path.join(DATA_DIR, "robaeya.json");

const cairoDateOffset = getCairoDateOffsetISO;

function generateInviteCode(existing: Set<string>): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  for (let attempt = 0; attempt < 30; attempt++) {
    let code = "";
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!existing.has(code)) return code;
  }
  return `RB${Math.floor(1000 + Math.random() * 9000)}`;
}

function createInitialSeedData(): LocalDatabase {
  const now = new Date().toISOString();

  const users: LocalUserRecord[] = [
    {
      id: "11111111-1111-4111-8111-111111111101",
      email: "ahmed.alex@robaeya.local",
      password: "Password123!",
      full_name: "أحمد محمود",
      country_code: "EG",
      completed_count: 4,
      rating_sum: 19,
      rating_count: 4,
      avatar_url: null,
      created_at: now,
    },
    {
      id: "11111111-1111-4111-8111-111111111102",
      email: "youssef.alex@robaeya.local",
      password: "Password123!",
      full_name: "يوسف عبد الرحمن",
      country_code: "EG",
      completed_count: 2,
      rating_sum: 10,
      rating_count: 2,
      avatar_url: null,
      created_at: now,
    },
    {
      id: "11111111-1111-4111-8111-111111111103",
      email: "omar.alex@robaeya.local",
      password: "Password123!",
      full_name: "عمر حسن",
      country_code: "EG",
      completed_count: 1,
      avatar_url: null,
      created_at: now,
    },
    {
      id: "11111111-1111-4111-8111-111111111104",
      email: "karim.alex@robaeya.local",
      password: "Password123!",
      full_name: "كريم طارق",
      country_code: "EG",
      completed_count: 0,
      avatar_url: null,
      created_at: now,
    },
    {
      id: "11111111-1111-4111-8111-111111111105",
      email: "mostafa.alex@robaeya.local",
      password: "Password123!",
      full_name: "مصطفى إبراهيم",
      country_code: "EG",
      completed_count: 3,
      rating_sum: 14,
      rating_count: 3,
      avatar_url: null,
      created_at: now,
    },
    {
      id: "11111111-1111-4111-8111-111111111106",
      email: "tarek.alex@robaeya.local",
      password: "Password123!",
      full_name: "طارق سعيد",
      country_code: "EG",
      completed_count: 2,
      avatar_url: null,
      created_at: now,
    },
  ];

  const g1 = "22222222-2222-4222-8222-222222222201";
  const g2 = "22222222-2222-4222-8222-222222222202";
  const g3 = "22222222-2222-4222-8222-222222222203";
  const g4 = "22222222-2222-4222-8222-222222222204";
  const g5 = "22222222-2222-4222-8222-222222222205";

  const groups: RobaeyaGroup[] = [
    {
      id: g1,
      creator_id: users[0].id,
      event_date: cairoDateOffset(0),
      prayer_time: "dhuhr",
      mosque_name: "مسجد القائد إبراهيم",
      mosque_address: "ميدان محطة الرمل، وسط الإسكندرية",
      mosque_osm_id: "way/seed-qaed-ibrahim",
      mosque_lat: 31.2016,
      mosque_lng: 29.9032,
      max_members: 5,
      visibility: "public",
      invite_code: null,
      description:
        "نتجمع قبل صلاة الظهر بـ ١٥ دقيقة عند الباب البحري. بعد الجنازة نوزع وجبات إطعام حول محطة الرمل، ثم نزور مريضاً في مستشفى الميري القريب.",
      status: "active",
      created_at: now,
    },
    {
      id: g2,
      creator_id: users[1].id,
      event_date: cairoDateOffset(1),
      prayer_time: "asr",
      mosque_name: "مسجد المواساة",
      mosque_address: "طريق الحرية، الحضرة، الإسكندرية",
      mosque_osm_id: "way/seed-mowasah",
      mosque_lat: 31.2085,
      mosque_lng: 29.9275,
      max_members: 4,
      visibility: "public",
      join_mode: "approval",
      invite_code: null,
      description:
        "مسجد المواساة غالباً فيه جنازات بعد العصر. بعد الدفن نتوجه لإطعام المحتاجين في محيط الحضرة ثم عيادة مريض في مستشفى المواساة المجاور.",
      status: "active",
      created_at: now,
    },
    {
      id: g3,
      creator_id: users[2].id,
      event_date: cairoDateOffset(2),
      prayer_time: "dhuhr",
      mosque_name: "مسجد سيدي جابر الشيخ",
      mosque_address: "شارع بورسعيد، سيدي جابر، الإسكندرية",
      mosque_osm_id: "way/seed-sidi-gaber",
      mosque_lat: 31.2244,
      mosque_lng: 29.9419,
      max_members: 5,
      visibility: "public",
      invite_code: null,
      description:
        "نتقابل بعد صلاة الظهر مباشرة، نشارك في تشييع الجنازة، وبعدها نمر على مطعم خيري لتوزيع وجبات ثم عيادة مريض في مستشفى سيدي جابر.",
      status: "active",
      created_at: now,
    },
    {
      id: g4,
      creator_id: users[3].id,
      event_date: cairoDateOffset(1),
      prayer_time: "dhuhr",
      mosque_name: "مسجد شرق المدينة",
      mosque_address: "شارع خليل حمادة، سيدي بشر، الإسكندرية",
      mosque_osm_id: "way/seed-sharq-elmadina",
      mosque_lat: 31.2578,
      mosque_lng: 29.9854,
      max_members: 3,
      visibility: "public",
      invite_code: null,
      description:
        "مجموعة لسكان شرق الإسكندرية (سيدي بشر وميامي). نبدأ بصلاة الظهر والجنازة ثم توزيع إطعام وعيادة مريض في مستشفى شرق المدينة القريب.",
      status: "active",
      created_at: now,
    },
    {
      id: g5,
      creator_id: users[4].id,
      event_date: cairoDateOffset(0),
      prayer_time: "asr",
      mosque_name: "مسجد أبو العباس المرسي",
      mosque_address: "ميدان المساجد، بحري، الإسكندرية",
      mosque_osm_id: "way/seed-abu-elabbas",
      mosque_lat: 31.2059,
      mosque_lng: 29.8825,
      max_members: 5,
      visibility: "private",
      invite_code: "ALEX26",
      description:
        "مجموعة خاصة للأصدقاء في بحري — نبدأ بالعصر في ساحة المرسي أبو العباس ثم إطعام مساكين على الكورنيش وعيادة مريض قريب.",
      status: "active",
      created_at: now,
    },
  ];

  const members: LocalMemberRecord[] = [
    { group_id: g1, user_id: users[0].id, role: "creator", joined_at: now },
    { group_id: g1, user_id: users[5].id, role: "member", joined_at: now },
    { group_id: g2, user_id: users[1].id, role: "creator", joined_at: now },
    { group_id: g3, user_id: users[2].id, role: "creator", joined_at: now },
    { group_id: g4, user_id: users[3].id, role: "creator", joined_at: now },
    { group_id: g5, user_id: users[4].id, role: "creator", joined_at: now },
  ];

  const comments: LocalCommentRecord[] = [
    {
      id: "33333333-3333-4333-8333-333333333301",
      group_id: g1,
      user_id: users[0].id,
      body: "السلام عليكم يا شباب، بإذن الله نبيت نية الصيام من الليلة ونتقابل عند الباب الرئيسي قبل الظهر بربع ساعة.",
      created_at: now,
    },
    {
      id: "33333333-3333-4333-8333-333333333302",
      group_id: g1,
      user_id: users[5].id,
      body: "وعليكم السلام، ممتاز جداً. أنا هجيب معايا ٥ وجبات جاهزة للإطعام بعد الصلاة إن شاء الله.",
      created_at: now,
    },
    {
      id: "33333333-3333-4333-8333-333333333303",
      group_id: g2,
      user_id: users[1].id,
      body: "بإذن الله التجمع عند الساحة الأمامية لمسجد المواساة قبل أذان العصر بـ ١٠ دقائق.",
      created_at: now,
    },
    {
      id: "33333333-3333-4333-8333-333333333304",
      group_id: g5,
      user_id: users[4].id,
      body: "أهلاً بكم في المجموعة الخاصة، كود الدعوة هو ALEX26 لمن يريد الانضمام.",
      created_at: now,
    },
  ];

  return { users, groups, members, comments, notifications: [] };
}

function syncLocalGroupTimeLifecycle(db: LocalDatabase): boolean {
  let changed = false;
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  db.notifications = db.notifications ?? [];
  db.joinRequests = db.joinRequests ?? [];

  for (const g of db.groups) {
    if (g.status !== "active") continue;
    const info = getGroupLifecycleInfo(
      g.event_date,
      g.prayer_time,
      g.status,
      nowMs
    );

    if (info.phase === "cancelled") {
      g.status = "cancelled";
      for (const r of db.joinRequests) {
        if (r.group_id === g.id && r.status === "pending") {
          r.status = "cancelled";
          r.responded_at = nowIso;
        }
      }
      db.notifications.push({
        id: crypto.randomUUID(),
        user_id: g.creator_id,
        group_id: g.id,
        title: `تم إلغاء مجموعة ${g.mosque_name} تلقائياً`,
        body: "مرّت ٤٨ ساعة على موعد المجموعة دون تأكيد إتمامها، لذلك أُغلقت كملغاة ولن تُحتسب في رصيد الرباعيات.",
        is_read: false,
        created_at: nowIso,
      });
      changed = true;
    } else if (info.phase === "awaiting_close" && !g.close_reminder_sent_at) {
      g.close_reminder_sent_at = nowIso;
      for (const r of db.joinRequests) {
        if (r.group_id === g.id && r.status === "pending") {
          r.status = "cancelled";
          r.responded_at = nowIso;
        }
      }
      db.notifications.push({
        id: crypto.randomUUID(),
        user_id: g.creator_id,
        group_id: g.id,
        title: `تذكير بإغلاق مجموعة ${g.mosque_name}`,
        body: "مرّ موعد مجموعتك. يرجى تأكيد إتمام الرباعية خلال ٤٨ ساعة حتى تُحتسب، وإلا ستُلغى تلقائياً دون احتساب.",
        is_read: false,
        created_at: nowIso,
      });
      changed = true;
    }
  }

  return changed;
}

function readDb(): LocalDatabase {
  if (!fs.existsSync(DATA_FILE)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const seed = createInitialSeedData();
    syncLocalGroupTimeLifecycle(seed);
    fs.writeFileSync(DATA_FILE, JSON.stringify(seed, null, 2), "utf8");
    return seed;
  }
  const raw = fs.readFileSync(DATA_FILE, "utf8");
  const db = JSON.parse(raw) as LocalDatabase;
  if (syncLocalGroupTimeLifecycle(db)) {
    writeDb(db);
  }
  return db;
}

function writeDb(db: LocalDatabase): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmpFile = `${DATA_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmpFile, DATA_FILE);
}

export function localGetUserById(userId: string | null | undefined) {
  if (!userId) return null;
  const db = readDb();
  const user = db.users.find((u) => u.id === userId) ?? null;
  if (!user) return null;
  return {
    ...user,
    country_code: user.country_code || "EG",
    phone: user.phone ?? null,
    completed_count: user.completed_count ?? 0,
    rating_sum: user.rating_sum ?? 0,
    rating_count: user.rating_count ?? 0,
  };
}

export function localSignIn(email: string, password: string) {
  const db = readDb();
  const user = db.users.find(
    (u) => u.email.toLowerCase() === email.trim().toLowerCase()
  );
  if (!user || !user.password || user.password !== password) {
    throw new Error("البريد الإلكتروني أو كلمة المرور غير صحيحة.");
  }
  return user;
}

export function localSignUp(
  fullName: string,
  email: string,
  password: string,
  countryCode = "EG",
  phone?: string | null
) {
  const db = readDb();
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error("صيغة البريد الإلكتروني غير صحيحة.");
  }
  if (fullName.trim().length < 2) {
    throw new Error("يرجى إدخال الاسم (حرفان على الأقل).");
  }
  if (password.length < 6) {
    throw new Error("كلمة المرور يجب أن تكون ٦ أحرف على الأقل.");
  }
  if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    throw new Error("هذا البريد الإلكتروني مسجل بالفعل. قم بتسجيل الدخول.");
  }
  const resolvedCountry = (countryCode || "EG").trim().toUpperCase();
  const phoneCheck = validateAndFormatMobilePhone(phone, resolvedCountry);
  if (!phoneCheck.ok) {
    throw new Error(phoneCheck.error);
  }
  const newUser: LocalUserRecord = {
    id: crypto.randomUUID(),
    email: normalizedEmail,
    password,
    full_name: fullName.trim() || "مستخدم رباعية",
    country_code: resolvedCountry,
    phone: phoneCheck.e164,
    completed_count: 0,
    avatar_url: null,
    created_at: new Date().toISOString(),
  };
  db.users.push(newUser);
  writeDb(db);
  return newUser;
}

export function localUpsertGoogleUser(
  email: string,
  fullName: string,
  avatarUrl: string | null = null
) {
  const db = readDb();
  const normalizedEmail = email.trim().toLowerCase();
  let user = db.users.find((u) => u.email.toLowerCase() === normalizedEmail);
  if (!user) {
    user = {
      id: crypto.randomUUID(),
      email: normalizedEmail,
      password: null,
      full_name: fullName.trim() || normalizedEmail.split("@")[0] || "مستخدم رباعية",
      country_code: "EG",
      completed_count: 0,
      avatar_url: avatarUrl,
      created_at: new Date().toISOString(),
    };
    db.users.push(user);
  } else {
    if (fullName.trim() && !user.full_name) {
      user.full_name = fullName.trim();
    }
    if (avatarUrl) {
      user.avatar_url = avatarUrl;
    }
  }
  writeDb(db);
  return user;
}

export function localGoogleDemoSignIn() {
  const db = readDb();
  const demoEmail = "visitor.alex@gmail.com";
  let user = db.users.find((u) => u.email === demoEmail);
  if (!user) {
    user = {
      id: crypto.randomUUID(),
      email: demoEmail,
      password: null,
      full_name: "زائر الإسكندرية (حساب جوجل تجريبي)",
      country_code: "EG",
      completed_count: 0,
      avatar_url: null,
      created_at: new Date().toISOString(),
    };
    db.users.push(user);
    writeDb(db);
  }
  return user;
}

export function localUpdateProfile(
  userId: string,
  fullName: string,
  countryCode?: string,
  phone?: string | null
) {
  const db = readDb();
  const user = db.users.find((u) => u.id === userId);
  if (!user) throw new Error("المستخدم غير موجود.");
  const trimmedName = fullName.trim();
  if (trimmedName.length < 2) {
    throw new Error("الاسم يجب أن يكون حرفين على الأقل.");
  }
  const nextCountry = countryCode
    ? countryCode.trim().toUpperCase()
    : user.country_code || "EG";

  if (phone !== undefined) {
    const phoneCheck = validateAndFormatMobilePhone(phone, nextCountry);
    if (!phoneCheck.ok) {
      throw new Error(phoneCheck.error);
    }
    user.phone = phoneCheck.e164;
  }

  user.full_name = trimmedName;
  user.country_code = nextCountry;
  writeDb(db);
  return user;
}

export function localDeleteAccount(userId: string): boolean {
  const db = readDb();
  const userIdx = db.users.findIndex((u) => u.id === userId);
  if (userIdx === -1) return false;

  const createdGroupIds = new Set(
    db.groups.filter((g) => g.creator_id === userId).map((g) => g.id)
  );

  // Notify fellow members of active non-solo groups created by this user
  const now = new Date().toISOString();
  const notifications = db.notifications ?? [];
  for (const g of db.groups) {
    if (
      g.creator_id === userId &&
      g.visibility !== "solo" &&
      isGroupDateActive(g.event_date, g.status)
    ) {
      const otherMembers = db.members.filter(
        (m) => m.group_id === g.id && m.user_id !== userId
      );
      for (const m of otherMembers) {
        notifications.push({
          id: crypto.randomUUID(),
          user_id: m.user_id,
          group_id: null,
          title: `تم إلغاء مجموعة ${g.mosque_name}`,
          body: "تم إلغاء هذه المجموعة لأن منشئها قام بحذف حسابه من التطبيق.",
          is_read: false,
          created_at: now,
        });
      }
    }
  }

  db.users.splice(userIdx, 1);
  db.groups = db.groups.filter((g) => !createdGroupIds.has(g.id));
  db.members = db.members.filter(
    (m) => m.user_id !== userId && !createdGroupIds.has(m.group_id)
  );
  db.comments = db.comments.filter(
    (c) => c.user_id !== userId && !createdGroupIds.has(c.group_id)
  );
  db.notifications = notifications
    .filter((n) => n.user_id !== userId)
    .map((n) =>
      n.group_id && createdGroupIds.has(n.group_id)
        ? { ...n, group_id: null }
        : n
    );
  db.joinRequests = (db.joinRequests ?? []).filter(
    (r) => r.user_id !== userId && !createdGroupIds.has(r.group_id)
  );
  db.ratings = (db.ratings ?? []).filter(
    (r) =>
      r.rater_id !== userId &&
      r.ratee_id !== userId &&
      !createdGroupIds.has(r.group_id)
  );
  db.resetTokens = (db.resetTokens ?? []).filter((t) => t.user_id !== userId);
  db.feedback = (db.feedback ?? []).filter((f) => f.user_id !== userId);

  writeDb(db);
  return true;
}

export function localRequestPasswordReset(
  email: string
): { token: string | null } {
  const db = readDb();
  const normalized = email.trim().toLowerCase();
  const user = db.users.find((u) => u.email.toLowerCase() === normalized);
  if (!user) {
    return { token: null };
  }

  const nowMs = Date.now();
  const validTokens = (db.resetTokens ?? []).filter(
    (t) => t.user_id !== user.id && Date.parse(t.expires_at) > nowMs
  );
  const token = crypto.randomBytes(24).toString("hex");
  validTokens.push({
    token,
    user_id: user.id,
    expires_at: new Date(nowMs + 15 * 60 * 1000).toISOString(),
  });
  db.resetTokens = validTokens;
  writeDb(db);
  return { token };
}

export function localResetPassword(
  token: string,
  newPassword: string
): LocalUserRecord {
  if (!token.trim()) {
    throw new Error("رابط إعادة تعيين كلمة المرور غير صالح.");
  }
  if (newPassword.length < 6) {
    throw new Error("كلمة المرور يجب أن تكون ٦ أحرف على الأقل.");
  }

  const db = readDb();
  const nowMs = Date.now();
  const entry = (db.resetTokens ?? []).find(
    (t) => t.token === token && Date.parse(t.expires_at) > nowMs
  );
  if (!entry) {
    throw new Error(
      "رابط إعادة تعيين كلمة المرور غير صالح أو انتهت صلاحيته. اطلب رابطاً جديداً."
    );
  }

  const user = db.users.find((u) => u.id === entry.user_id);
  if (!user) {
    throw new Error("الحساب غير موجود.");
  }

  user.password = newPassword;
  db.resetTokens = (db.resetTokens ?? []).filter((t) => t.token !== token);
  writeDb(db);
  return user;
}

export interface ActiveGroupSummary {
  id: string;
  event_date: string;
  prayer_time: PrayerTime;
  mosque_name: string;
  mosque_address: string | null;
  max_members: number;
  visibility: GroupVisibility;
  role: "creator" | "member";
  member_count: number;
}

export function localGetActiveGroups(
  userId: string | null
): ActiveGroupSummary[] {
  if (!userId) return [];
  const db = readDb();
  const userMemberships = new Map(
    db.members
      .filter((m) => m.user_id === userId)
      .map((m) => [m.group_id, m.role])
  );

  return db.groups
    .filter(
      (g) =>
        userMemberships.has(g.id) &&
        isGroupDateActive(g.event_date, g.status, g.prayer_time)
    )
    .sort((a, b) => a.event_date.localeCompare(b.event_date))
    .slice(0, 6)
    .map((g) => ({
      id: g.id,
      event_date: g.event_date,
      prayer_time: g.prayer_time,
      mosque_name: g.mosque_name,
      mosque_address: g.mosque_address,
      max_members: g.max_members,
      visibility: g.visibility,
      role: userMemberships.get(g.id) ?? "member",
      member_count: db.members.filter((m) => m.group_id === g.id).length,
    }));
}

export function localGetActiveGroupId(userId: string | null): string | null {
  return localGetActiveGroups(userId)[0]?.id ?? null;
}

export function localGetNearbyGroups(
  lat: number,
  lng: number,
  radiusKm: number
): NearbyGroupItem[] {
  const db = readDb();
  const usersById = new Map(db.users.map((u) => [u.id, u]));

  const results: NearbyGroupItem[] = [];
  for (const g of db.groups) {
    if (
      g.visibility !== "public" ||
      !isGroupOpenForJoining(g.event_date, g.prayer_time, g.status)
    ) {
      continue;
    }
    const memberCount = db.members.filter((m) => m.group_id === g.id).length;
    if (memberCount >= g.max_members) continue;

    const dist = haversineKm(lat, lng, g.mosque_lat, g.mosque_lng);
    if (dist > Math.max(radiusKm, 1)) continue;

    const creatorUser = usersById.get(g.creator_id);
    const rCount = creatorUser?.rating_count ?? 0;
    const rSum = creatorUser?.rating_sum ?? 0;

    results.push({
      id: g.id,
      creator_id: g.creator_id,
      creator_name: creatorUser?.full_name ?? "مستخدم رباعية",
      creator_completed_count: creatorUser?.completed_count ?? 0,
      creator_rating_avg: rCount > 0 ? Math.round((rSum / rCount) * 10) / 10 : 0,
      creator_rating_count: rCount,
      event_date: g.event_date,
      prayer_time: g.prayer_time,
      mosque_name: g.mosque_name,
      mosque_address: g.mosque_address,
      mosque_lat: g.mosque_lat,
      mosque_lng: g.mosque_lng,
      max_members: g.max_members,
      member_count: memberCount,
      join_mode: g.join_mode ?? "instant",
      description: g.description,
      distance_km: dist,
      created_at: g.created_at,
    });
  }

  return results.sort(
    (a, b) => a.distance_km - b.distance_km || a.event_date.localeCompare(b.event_date)
  );
}

export function localGetGroupDetail(groupId: string, viewerId: string | null) {
  const db = readDb();
  const group = db.groups.find((g) => g.id === groupId);
  if (!group) return null;

  const isMember = Boolean(
    viewerId && db.members.some((m) => m.group_id === groupId && m.user_id === viewerId)
  );
  const canView =
    (group.visibility === "public" && isGroupDateActive(group.event_date, group.status)) ||
    isMember ||
    (viewerId !== null && group.creator_id === viewerId);

  if (!canView) return null;

  const usersById = new Map(db.users.map((u) => [u.id, u]));
  const members: GroupMemberWithProfile[] = db.members
    .filter((m) => m.group_id === groupId)
    .map((m) => {
      const u = viewerId ? usersById.get(m.user_id) : undefined;
      return {
        ...m,
        profile: u
          ? {
              id: u.id,
              full_name: u.full_name,
              completed_count: u.completed_count ?? 0,
              rating_sum: u.rating_sum ?? 0,
              rating_count: u.rating_count ?? 0,
              phone: isMember ? (u.phone ?? null) : null,
              avatar_url: u.avatar_url,
            }
          : null,
      };
    });

  const comments: GroupCommentWithProfile[] = isMember
    ? db.comments
        .filter((c) => c.group_id === groupId)
        .map((c) => {
          const u = usersById.get(c.user_id);
          return {
            ...c,
            profile: u
              ? { id: u.id, full_name: u.full_name, avatar_url: u.avatar_url }
              : null,
          };
        })
    : [];

  const allReqs = db.joinRequests ?? [];
  const pendingRequests: GroupJoinRequestWithProfile[] =
    viewerId && group.creator_id === viewerId
      ? allReqs
          .filter((r) => r.group_id === groupId && r.status === "pending")
          .sort((a, b) => a.created_at.localeCompare(b.created_at))
          .map((r) => {
            const u = usersById.get(r.user_id);
            return {
              id: r.id,
              group_id: r.group_id,
              user_id: r.user_id,
              status: r.status,
              created_at: r.created_at,
              profile: u
                ? {
                    id: u.id,
                    full_name: u.full_name,
                    completed_count: u.completed_count ?? 0,
                    avatar_url: u.avatar_url,
                  }
                : null,
            };
          })
      : [];

  let myJoinRequestStatus: JoinRequestStatus | null = null;
  if (viewerId && !isMember) {
    const mine = allReqs
      .filter((r) => r.group_id === groupId && r.user_id === viewerId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
    myJoinRequestStatus = mine[0]?.status ?? null;
  }

  const allRatings = db.ratings ?? [];
  const mySubmittedRatings: GroupMySubmittedRating[] =
    viewerId && isMember
      ? allRatings
          .filter((r) => r.group_id === groupId && r.rater_id === viewerId)
          .map((r) => ({
            ratee_id: r.ratee_id,
            rating: r.rating,
            is_anonymous: r.is_anonymous,
            created_at: r.created_at,
          }))
      : [];

  const receivedRatings: GroupReceivedRating[] =
    viewerId && isMember
      ? allRatings
          .filter((r) => r.group_id === groupId && r.ratee_id === viewerId)
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((r) => ({
            id: r.id,
            rating: r.rating,
            is_anonymous: r.is_anonymous,
            rater_name: r.is_anonymous
              ? null
              : (usersById.get(r.rater_id)?.full_name ?? "عضو رباعية"),
            created_at: r.created_at,
          }))
      : [];

  return {
    group: { ...group, join_mode: group.join_mode ?? "instant" },
    members,
    comments,
    pendingRequests,
    myJoinRequestStatus,
    mySubmittedRatings,
    receivedRatings,
  };
}

export function localSubmitMemberRating(
  raterId: string,
  groupId: string,
  rateeId: string,
  rating: number,
  isAnonymous: boolean
): string {
  if (!rateeId || rateeId === raterId) {
    throw new Error("لا يمكنك تقييم نفسك.");
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new Error("التقييم يجب أن يكون من ١ إلى ٥ نجوم.");
  }

  const db = readDb();
  const group = db.groups.find((g) => g.id === groupId);
  if (!group) throw new Error("المجموعة غير موجودة.");
  if (group.visibility === "solo") {
    throw new Error("لا يوجد تقييم للرباعيات الفردية.");
  }
  if (group.status !== "completed") {
    throw new Error("يمكن تقييم الأعضاء بعد تأكيد إتمام المجموعة فقط.");
  }

  if (!db.members.some((m) => m.group_id === groupId && m.user_id === raterId)) {
    throw new Error("أعضاء المجموعة فقط يمكنهم تقييم بعضهم.");
  }
  if (!db.members.some((m) => m.group_id === groupId && m.user_id === rateeId)) {
    throw new Error("الشخص المحدد ليس عضواً في هذه المجموعة.");
  }

  db.ratings = db.ratings ?? [];
  if (
    db.ratings.some(
      (r) => r.group_id === groupId && r.rater_id === raterId && r.ratee_id === rateeId
    )
  ) {
    throw new Error("لقد قمت بتقييم هذا العضو بالفعل في هذه المجموعة.");
  }

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  db.ratings.push({
    id,
    group_id: groupId,
    rater_id: raterId,
    ratee_id: rateeId,
    rating,
    is_anonymous: Boolean(isAnonymous),
    created_at: now,
  });

  const ratee = db.users.find((u) => u.id === rateeId);
  if (ratee) {
    ratee.rating_sum = (ratee.rating_sum ?? 0) + rating;
    ratee.rating_count = (ratee.rating_count ?? 0) + 1;
  }

  const rater = db.users.find((u) => u.id === raterId);
  const raterName = rater?.full_name ?? "عضو رباعية";
  db.notifications = db.notifications ?? [];
  db.notifications.push({
    id: crypto.randomUUID(),
    user_id: rateeId,
    group_id: groupId,
    title: `تقييم جديد في رباعية ${group.mosque_name}`,
    body: isAnonymous
      ? `حصلت على تقييم ${rating} من ٥ نجوم من أحد أعضاء المجموعة.`
      : `قيّمك ${raterName} بـ ${rating} من ٥ نجوم.`,
    is_read: false,
    created_at: now,
  });

  writeDb(db);
  return id;
}

export function localGetMyPendingJoinRequests(
  userId: string | null | undefined
): MyJoinRequestItem[] {
  if (!userId) return [];
  const db = readDb();
  const groupsById = new Map(db.groups.map((g) => [g.id, g]));
  return (db.joinRequests ?? [])
    .filter((r) => {
      if (r.user_id !== userId || r.status !== "pending") return false;
      const g = groupsById.get(r.group_id);
      return Boolean(g && isGroupDateActive(g.event_date, g.status));
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((r) => {
      const g = groupsById.get(r.group_id)!;
      return {
        id: r.id,
        group_id: r.group_id,
        status: r.status,
        created_at: r.created_at,
        group: {
          id: g.id,
          mosque_name: g.mosque_name,
          mosque_address: g.mosque_address,
          event_date: g.event_date,
          prayer_time: g.prayer_time,
          status: g.status,
        },
      };
    });
}

function autoCancelUserPendingRequests(
  db: LocalDatabase,
  userId: string,
  eventDate: string,
  newActiveCount: number,
  excludeRequestId?: string
): void {
  db.joinRequests = db.joinRequests ?? [];
  const groupsById = new Map(db.groups.map((g) => [g.id, g]));
  const now = new Date().toISOString();
  for (const r of db.joinRequests) {
    if (r.user_id !== userId || r.status !== "pending") continue;
    if (excludeRequestId && r.id === excludeRequestId) continue;
    const g = groupsById.get(r.group_id);
    if (!g) continue;
    if (g.event_date === eventDate || newActiveCount >= 3) {
      r.status = "cancelled";
      r.responded_at = now;
    }
  }
}

export function localCreateGroup(
  userId: string,
  input: {
    event_date: string;
    prayer_time: PrayerTime;
    mosque_name: string;
    mosque_address: string | null;
    mosque_osm_id: string;
    mosque_lat: number;
    mosque_lng: number;
    max_members: number;
    visibility: GroupVisibility;
    join_mode?: JoinMode;
    description: string | null;
  }
): RobaeyaGroup {
  if (input.event_date < getCairoTodayISO()) {
    throw new Error("يجب اختيار تاريخ اليوم أو تاريخ قادم.");
  }

  const activeGroups = localGetActiveGroups(userId);
  const upcomingActiveCount = activeGroups.filter((g) =>
    isGroupOpenForJoining(g.event_date, g.prayer_time, "active")
  ).length;
  if (activeGroups.some((g) => g.event_date === input.event_date)) {
    throw new Error(
      "لديك مجموعة نشطة بالفعل في نفس هذا اليوم. يمكنك اختيار يوم آخر."
    );
  }
  if (upcomingActiveCount >= 3) {
    throw new Error(
      "وصلت للحد الأقصى وهو ٣ مجموعات نشطة في أيام مختلفة."
    );
  }
  if (input.prayer_time !== "dhuhr" && input.prayer_time !== "asr") {
    throw new Error("ميعاد الصلاة يجب أن يكون الظهر أو العصر فقط.");
  }
  if (!isGroupOpenForJoining(input.event_date, input.prayer_time, "active")) {
    throw new Error("فات موعد هذه الصلاة اليوم. اختر صلاة العصر أو يوماً قادماً.");
  }
  if (
    input.visibility !== "public" &&
    input.visibility !== "private" &&
    input.visibility !== "solo"
  ) {
    throw new Error("نوع الرباعية غير صالح.");
  }
  const isSolo = input.visibility === "solo";
  const resolvedMaxMembers = isSolo ? 1 : input.max_members;
  const resolvedJoinMode: JoinMode =
    input.visibility === "public" && input.join_mode === "approval"
      ? "approval"
      : "instant";
  if (!isSolo && (!Number.isInteger(resolvedMaxMembers) || resolvedMaxMembers < 2 || resolvedMaxMembers > 5)) {
    throw new Error("عدد أفراد المجموعة يجب أن يكون بين ٢ و ٥ أفراد.");
  }
  if (!Number.isFinite(input.mosque_lat) || !Number.isFinite(input.mosque_lng)) {
    throw new Error("إحداثيات المسجد غير صالحة.");
  }

  const db = readDb();
  const existingCodes = new Set(
    db.groups.map((g) => g.invite_code).filter(Boolean) as string[]
  );
  const now = new Date().toISOString();

  const newGroup: RobaeyaGroup = {
    id: crypto.randomUUID(),
    creator_id: userId,
    event_date: input.event_date,
    prayer_time: input.prayer_time,
    mosque_name: input.mosque_name.trim(),
    mosque_address: input.mosque_address?.trim() || null,
    mosque_osm_id: input.mosque_osm_id.trim(),
    mosque_lat: input.mosque_lat,
    mosque_lng: input.mosque_lng,
    max_members: resolvedMaxMembers,
    visibility: input.visibility,
    join_mode: resolvedJoinMode,
    invite_code:
      input.visibility === "private" ? generateInviteCode(existingCodes) : null,
    description: input.description?.trim() || null,
    status: "active",
    created_at: now,
  };

  db.groups.push(newGroup);
  db.members.push({
    group_id: newGroup.id,
    user_id: userId,
    role: "creator",
    joined_at: now,
  });
  autoCancelUserPendingRequests(
    db,
    userId,
    input.event_date,
    upcomingActiveCount + 1
  );
  writeDb(db);
  return newGroup;
}

export function localJoinGroup(
  userId: string,
  opts: { groupId?: string | null; inviteCode?: string | null }
): string {
  const db = readDb();
  let target: RobaeyaGroup | undefined;

  if (opts.inviteCode?.trim()) {
    const code = opts.inviteCode.trim().toUpperCase();
    target = db.groups.find((g) => g.invite_code?.toUpperCase() === code);
    if (!target) {
      throw new Error("كود الدعوة غير صحيح. تأكد من الكود وحاول مرة أخرى.");
    }
  } else if (opts.groupId) {
    target = db.groups.find((g) => g.id === opts.groupId);
    if (!target) throw new Error("المجموعة غير موجودة.");
    if (target.visibility === "solo") {
      throw new Error("هذه رباعية فردية خاصة ولا يمكن الانضمام إليها.");
    }
    if (target.visibility === "private") {
      throw new Error("هذه المجموعة مقفولة ولا يمكن الانضمام إليها إلا بكود الدعوة.");
    }
    if (target.visibility === "public" && target.join_mode === "approval") {
      throw new Error("هذه المجموعة تتطلب موافقة منشئ المجموعة. يرجى إرسال طلب انضمام.");
    }
  } else {
    throw new Error("يجب تحديد المجموعة أو إدخال كود الدعوة.");
  }

  if (db.members.some((m) => m.group_id === target.id && m.user_id === userId)) {
    return target.id;
  }

  if (target.status !== "active") {
    throw new Error("هذه المجموعة منتهية أو تم إلغاؤها.");
  }
  if (!isGroupOpenForJoining(target.event_date, target.prayer_time, target.status)) {
    throw new Error("بدأ موعد هذه المجموعة بالفعل ولم يعد متاحاً الانضمام إليها.");
  }

  const activeGroups = localGetActiveGroups(userId);
  const upcomingActiveCount = activeGroups.filter((g) =>
    isGroupOpenForJoining(g.event_date, g.prayer_time, "active")
  ).length;
  if (activeGroups.some((g) => g.event_date === target.event_date)) {
    throw new Error(
      "أنت بالفعل عضو في مجموعة نشطة أخرى في نفس اليوم. يمكنك الانضمام لمجموعة في يوم مختلف."
    );
  }
  if (upcomingActiveCount >= 3) {
    throw new Error(
      "وصلت للحد الأقصى وهو ٣ مجموعات نشطة في أيام مختلفة."
    );
  }

  const count = db.members.filter((m) => m.group_id === target.id).length;
  if (count >= target.max_members) {
    throw new Error("اكتمل عدد أفراد هذه المجموعة.");
  }

  db.members.push({
    group_id: target.id,
    user_id: userId,
    role: "member",
    joined_at: new Date().toISOString(),
  });
  autoCancelUserPendingRequests(
    db,
    userId,
    target.event_date,
    activeGroups.length + 1
  );
  if (count + 1 >= target.max_members) {
    const nowIso = new Date().toISOString();
    for (const r of db.joinRequests ?? []) {
      if (r.group_id === target.id && r.status === "pending") {
        r.status = "cancelled";
        r.responded_at = nowIso;
      }
    }
  }
  writeDb(db);
  return target.id;
}

export function localRequestJoinGroup(userId: string, groupId: string): string {
  const db = readDb();
  const group = db.groups.find((g) => g.id === groupId);
  if (!group) throw new Error("المجموعة غير موجودة.");
  if (group.visibility !== "public" || group.join_mode !== "approval") {
    throw new Error("هذه المجموعة لا تستخدم نظام طلبات الانضمام.");
  }
  if (group.status !== "active") {
    throw new Error("هذه المجموعة منتهية أو تم إلغاؤها.");
  }
  if (!isGroupOpenForJoining(group.event_date, group.prayer_time, group.status)) {
    throw new Error("بدأ موعد هذه المجموعة بالفعل ولم يعد متاحاً الانضمام إليها.");
  }
  if (db.members.some((m) => m.group_id === groupId && m.user_id === userId)) {
    throw new Error("أنت بالفعل عضو في هذه المجموعة.");
  }

  db.joinRequests = db.joinRequests ?? [];
  if (
    db.joinRequests.some(
      (r) => r.group_id === groupId && r.user_id === userId && r.status === "pending"
    )
  ) {
    throw new Error("لديك طلب انضمام معلّق بالفعل لهذه المجموعة.");
  }

  const activeGroups = localGetActiveGroups(userId);
  if (activeGroups.some((g) => g.event_date === group.event_date)) {
    throw new Error("لديك رباعية نشطة بالفعل في نفس هذا اليوم.");
  }
  if (activeGroups.length >= 3) {
    throw new Error("وصلت للحد الأقصى وهو ٣ رباعيات نشطة في أيام مختلفة.");
  }

  const memberCount = db.members.filter((m) => m.group_id === groupId).length;
  if (memberCount >= group.max_members) {
    throw new Error("اكتمل عدد أفراد هذه المجموعة بالفعل.");
  }

  const pendingCount = localGetMyPendingJoinRequests(userId).length;
  if (pendingCount >= 5) {
    throw new Error(
      "وصلت للحد الأقصى وهو ٥ طلبات انضمام معلّقة. يمكنك إلغاء أحد طلباتك السابقة أولاً."
    );
  }

  const now = new Date().toISOString();
  const reqId = crypto.randomUUID();
  db.joinRequests.push({
    id: reqId,
    group_id: groupId,
    user_id: userId,
    status: "pending",
    created_at: now,
    responded_at: null,
  });

  const requester = db.users.find((u) => u.id === userId);
  const requesterName = requester?.full_name ?? "مستخدم رباعية";
  db.notifications = db.notifications ?? [];
  db.notifications.push({
    id: crypto.randomUUID(),
    user_id: group.creator_id,
    group_id: groupId,
    title: `طلب انضمام جديد في ${group.mosque_name}`,
    body: `طلب ${requesterName} الانضمام إلى مجموعتك. يمكنك قبول أو رفض الطلب من صفحة المجموعة.`,
    is_read: false,
    created_at: now,
  });

  writeDb(db);
  return reqId;
}

export function localCancelJoinRequest(userId: string, groupId: string): boolean {
  const db = readDb();
  db.joinRequests = db.joinRequests ?? [];
  const now = new Date().toISOString();
  let changed = false;
  for (const r of db.joinRequests) {
    if (r.group_id === groupId && r.user_id === userId && r.status === "pending") {
      r.status = "cancelled";
      r.responded_at = now;
      changed = true;
    }
  }
  if (changed) writeDb(db);
  return changed;
}

export function localRespondJoinRequest(
  creatorId: string,
  requestId: string,
  decision: "approve" | "reject"
): "approved" | "rejected" {
  const db = readDb();
  db.joinRequests = db.joinRequests ?? [];
  const req = db.joinRequests.find((r) => r.id === requestId);
  if (!req) throw new Error("طلب الانضمام غير موجود.");
  if (req.status !== "pending") {
    throw new Error("تم التعامل مع هذا الطلب مسبقاً أو تم إلغاؤه.");
  }

  const group = db.groups.find((g) => g.id === req.group_id);
  if (!group || group.creator_id !== creatorId) {
    throw new Error("منشئ المجموعة فقط يمكنه قبول أو رفض طلبات الانضمام.");
  }
  if (group.status !== "active") {
    throw new Error("هذه المجموعة منتهية أو مغلقة.");
  }
  if (!isGroupOpenForJoining(group.event_date, group.prayer_time, group.status)) {
    throw new Error(
      "بدأ موعد هذه المجموعة بالفعل ولم يعد متاحاً قبول طلبات انضمام جديدة."
    );
  }

  const now = new Date().toISOString();
  db.notifications = db.notifications ?? [];

  if (decision === "reject") {
    req.status = "rejected";
    req.responded_at = now;
    db.notifications.push({
      id: crypto.randomUUID(),
      user_id: req.user_id,
      group_id: group.id,
      title: `تحديث حول طلب الانضمام في ${group.mosque_name}`,
      body: "لم يتم قبول طلب انضمامك إلى المجموعة. يمكنك التقديم لمجموعات أخرى قريبة منك.",
      is_read: false,
      created_at: now,
    });
    writeDb(db);
    return "rejected";
  }

  const memberCount = db.members.filter((m) => m.group_id === group.id).length;
  if (memberCount >= group.max_members) {
    throw new Error("اكتمل عدد أفراد المجموعة بالفعل.");
  }

  const requesterActive = localGetActiveGroups(req.user_id);
  if (requesterActive.some((g) => g.event_date === group.event_date)) {
    req.status = "cancelled";
    req.responded_at = now;
    writeDb(db);
    throw new Error(
      "انضم هذا المستخدم بالفعل إلى رباعية أخرى في نفس اليوم، وتم إغلاق طلبه تلقائياً."
    );
  }
  if (requesterActive.length >= 3) {
    req.status = "cancelled";
    req.responded_at = now;
    writeDb(db);
    throw new Error(
      "وصل هذا المستخدم للحد الأقصى (٣ رباعيات نشطة)، وتم إغلاق طلبه تلقائياً."
    );
  }

  if (!db.members.some((m) => m.group_id === group.id && m.user_id === req.user_id)) {
    db.members.push({
      group_id: group.id,
      user_id: req.user_id,
      role: "member",
      joined_at: now,
    });
  }

  req.status = "approved";
  req.responded_at = now;

  // Auto-close all other pending requests for this user on the same day (or all if now at 3 active)
  autoCancelUserPendingRequests(
    db,
    req.user_id,
    group.event_date,
    requesterActive.length + 1,
    req.id
  );

  // If group is now full, auto-close remaining pending requests for this group
  if (memberCount + 1 >= group.max_members) {
    for (const r of db.joinRequests) {
      if (r.group_id === group.id && r.status === "pending") {
        r.status = "cancelled";
        r.responded_at = now;
      }
    }
  }

  db.notifications.push({
    id: crypto.randomUUID(),
    user_id: req.user_id,
    group_id: group.id,
    title: `تم قبول انضمامك إلى مجموعة ${group.mosque_name}`,
    body: "مبارك! وافق منشئ المجموعة على طلبك وأصبحت الآن عضواً في المجموعة. يمكنك متابعة التفاصيل والتنسيق مع الأعضاء.",
    is_read: false,
    created_at: now,
  });

  writeDb(db);
  return "approved";
}

export function localUpdateGroup(
  userId: string,
  groupId: string,
  input: {
    prayer_time: PrayerTime;
    max_members: number;
    visibility: GroupVisibility;
    join_mode?: JoinMode;
    description: string | null;
  }
): RobaeyaGroup {
  const db = readDb();
  const group = db.groups.find((g) => g.id === groupId);
  if (!group) throw new Error("المجموعة غير موجودة.");
  if (group.creator_id !== userId) {
    throw new Error("منشئ المجموعة فقط يمكنه تعديل بياناتها.");
  }
  if (group.status !== "active") {
    throw new Error("لا يمكن تعديل مجموعة منتهية أو ملغاة.");
  }
  if (!isGroupOpenForJoining(group.event_date, group.prayer_time, group.status)) {
    throw new Error("بدأ موعد المجموعة بالفعل ولا يمكن تعديل بياناتها.");
  }
  if (input.prayer_time !== "dhuhr" && input.prayer_time !== "asr") {
    throw new Error("ميعاد الصلاة يجب أن يكون الظهر أو العصر فقط.");
  }
  if (!isGroupOpenForJoining(group.event_date, input.prayer_time, "active")) {
    throw new Error("فات موعد هذه الصلاة اليوم. اختر وقت صلاة قادم.");
  }

  if (group.visibility === "solo") {
    group.prayer_time = input.prayer_time;
    group.description = input.description?.trim() || null;
    writeDb(db);
    return group;
  }

  if (input.visibility !== "public" && input.visibility !== "private") {
    throw new Error("نوع المجموعة غير صالح.");
  }

  const currentCount = db.members.filter((m) => m.group_id === groupId).length;
  const minAllowed = Math.max(2, currentCount);
  if (!Number.isInteger(input.max_members) || input.max_members < minAllowed || input.max_members > 5) {
    throw new Error(
      `الحد الأقصى للأفراد يجب أن يكون بين ${minAllowed} و ٥ أفراد.`
    );
  }

  const changes: string[] = [];
  if (group.prayer_time !== input.prayer_time) {
    changes.push(`ميعاد الصلاة (${formatPrayerTime(input.prayer_time)})`);
  }
  if (group.max_members !== input.max_members) {
    changes.push(`الحد الأقصى (${input.max_members} أفراد)`);
  }
  if (group.visibility !== input.visibility) {
    changes.push(
      `الخصوصية (${input.visibility === "private" ? "مقفولة" : "مفتوحة"})`
    );
  }
  const nextDesc = input.description?.trim() || null;
  if ((group.description ?? null) !== nextDesc) {
    changes.push("خطة باقي الرباعية");
  }

  group.prayer_time = input.prayer_time;
  group.max_members = input.max_members;
  group.visibility = input.visibility;
  group.join_mode =
    input.visibility === "public"
      ? (input.join_mode ?? group.join_mode ?? "instant")
      : "instant";
  group.description = nextDesc;

  if (input.visibility === "public") {
    group.invite_code = null;
  } else if (!group.invite_code) {
    const existingCodes = new Set(
      db.groups.map((g) => g.invite_code).filter(Boolean) as string[]
    );
    group.invite_code = generateInviteCode(existingCodes);
  }

  // Notify all other members in the group
  db.notifications = db.notifications ?? [];
  const otherMembers = db.members.filter(
    (m) => m.group_id === groupId && m.user_id !== userId
  );
  const summary =
    changes.length > 0
      ? `تم تعديل: ${changes.join("، ")}.`
      : "قام منشئ المجموعة بتحديث بيانات المجموعة.";
  const now = new Date().toISOString();

  for (const member of otherMembers) {
    db.notifications.push({
      id: crypto.randomUUID(),
      user_id: member.user_id,
      group_id: groupId,
      title: `تحديث في مجموعة ${group.mosque_name}`,
      body: summary,
      is_read: false,
      created_at: now,
    });
  }

  writeDb(db);
  return group;
}

export function localCompleteGroup(userId: string, groupId: string): number {
  const db = readDb();
  const group = db.groups.find((g) => g.id === groupId);
  if (!group) throw new Error("المجموعة غير موجودة.");
  if (group.creator_id !== userId) {
    throw new Error("منشئ المجموعة فقط يمكنه تأكيد إتمام الرباعية.");
  }
  if (group.status !== "active") {
    throw new Error("هذه المجموعة مغلقة أو مكتملة بالفعل.");
  }

  group.status = "completed";
  const nowIso = new Date().toISOString();
  for (const r of db.joinRequests ?? []) {
    if (r.group_id === groupId && r.status === "pending") {
      r.status = "cancelled";
      r.responded_at = nowIso;
    }
  }
  let updated = 0;

  // Increment trust score (+1) and notify members ONLY for group Roba'eyas (not solo)
  if (group.visibility !== "solo") {
    const groupMemberIds = new Set(
      db.members.filter((m) => m.group_id === groupId).map((m) => m.user_id)
    );

    for (const u of db.users) {
      if (groupMemberIds.has(u.id)) {
        u.completed_count = (u.completed_count ?? 0) + 1;
        updated++;
      }
    }

    db.notifications = db.notifications ?? [];
    const now = new Date().toISOString();
    for (const memberId of groupMemberIds) {
      if (memberId === userId) continue;
      db.notifications.push({
        id: crypto.randomUUID(),
        user_id: memberId,
        group_id: groupId,
        title: `تقبّل الله! تم إتمام رباعية ${group.mosque_name}`,
        body: "تم تأكيد إتمام أعمال الرباعية وإغلاق المجموعة، وتمت إضافة +١ إلى رصيد رباعياتك.",
        is_read: false,
        created_at: now,
      });
    }
  }

  writeDb(db);
  return updated;
}

export function localLeaveOrCancelGroup(userId: string, groupId: string) {
  const db = readDb();
  const group = db.groups.find((g) => g.id === groupId);
  if (!group) throw new Error("المجموعة غير موجودة.");

  if (group.creator_id === userId) {
    if (group.status !== "active") {
      return "cancelled";
    }
    group.status = "cancelled";
    db.notifications = db.notifications ?? [];
    const now = new Date().toISOString();
    for (const r of db.joinRequests ?? []) {
      if (r.group_id === groupId && r.status === "pending") {
        r.status = "cancelled";
        r.responded_at = now;
      }
    }
    const otherMembers = db.members.filter(
      (m) => m.group_id === groupId && m.user_id !== userId
    );
    for (const member of otherMembers) {
      db.notifications.push({
        id: crypto.randomUUID(),
        user_id: member.user_id,
        group_id: groupId,
        title: `تم إلغاء مجموعة ${group.mosque_name}`,
        body: "قام منشئ المجموعة بإلغائها. يمكنك الآن الانضمام لمجموعة أخرى أو إنشاء مجموعة جديدة.",
        is_read: false,
        created_at: now,
      });
    }
    writeDb(db);
    return "cancelled";
  } else {
    if (
      group.status !== "active" ||
      !isGroupOpenForJoining(group.event_date, group.prayer_time, group.status)
    ) {
      throw new Error("بدأ موعد المجموعة بالفعل ولا يمكن مغادرتها الآن.");
    }
    db.members = db.members.filter(
      (m) => !(m.group_id === groupId && m.user_id === userId)
    );
    writeDb(db);
    return "left";
  }
}

export function localGetNotifications(userId: string): AppNotification[] {
  const db = readDb();
  return (db.notifications ?? [])
    .filter((n) => n.user_id === userId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 50);
}

export function localMarkNotificationsRead(
  userId: string,
  notificationId?: string
) {
  const db = readDb();
  db.notifications = db.notifications ?? [];
  for (const n of db.notifications) {
    if (n.user_id !== userId) continue;
    if (!notificationId || n.id === notificationId) {
      n.is_read = true;
    }
  }
  writeDb(db);
}

export function localAddComment(userId: string, groupId: string, body: string) {
  const db = readDb();
  const group = db.groups.find((g) => g.id === groupId);
  if (!group || !isGroupDateActive(group.event_date, group.status, group.prayer_time)) {
    throw new Error("لا يمكن إضافة تعليق لمجموعة غير نشطة.");
  }
  const isMember = db.members.some(
    (m) => m.group_id === groupId && m.user_id === userId
  );
  if (!isMember) throw new Error("التعليقات متاحة لأعضاء المجموعة فقط.");

  const comment: LocalCommentRecord = {
    id: crypto.randomUUID(),
    group_id: groupId,
    user_id: userId,
    body: body.trim(),
    created_at: new Date().toISOString(),
  };
  db.comments.push(comment);
  writeDb(db);
  return comment;
}

export function localLogAnalyticsEvent(
  event: Omit<LocalAnalyticsEventRecord, "created_at">
) {
  const db = readDb();
  const list = db.analyticsEvents ?? [];
  list.push({
    ...event,
    created_at: new Date().toISOString(),
  });
  db.analyticsEvents = list.slice(-1000);
  writeDb(db);
}

export function localDeleteComment(userId: string, commentId: string) {
  const db = readDb();
  const comment = db.comments.find((c) => c.id === commentId);
  if (!comment) return;
  const group = db.groups.find((g) => g.id === comment.group_id);
  if (comment.user_id !== userId && group?.creator_id !== userId) {
    throw new Error("لا تملك صلاحية حذف هذا التعليق.");
  }
  db.comments = db.comments.filter((c) => c.id !== commentId);
  writeDb(db);
}

export function localGetMyFeedback(userId: string): UserFeedbackItem[] {
  const db = readDb();
  return (db.feedback ?? [])
    .filter((f) => f.user_id === userId)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 20);
}

export function localSubmitFeedback(
  userId: string,
  category: FeedbackCategory,
  subject: string,
  message: string,
  pagePath: string | null = null
): UserFeedbackItem {
  const cleanSub = subject.trim();
  const cleanMsg = message.trim();
  if (!["bug", "feature", "abuse"].includes(category)) {
    throw new Error("نوع الرسالة غير صالح.");
  }
  if (cleanSub.length < 4 || cleanSub.length > 120) {
    throw new Error("يجب أن يكون العنوان بين ٤ و١٢٠ حرفاً.");
  }
  if (cleanMsg.length < 10 || cleanMsg.length > 1500) {
    throw new Error("يجب أن تكون التفاصيل بين ١٠ و١٥٠٠ حرف.");
  }

  const db = readDb();
  const list = db.feedback ?? [];
  const sinceMs = Date.now() - 24 * 60 * 60 * 1000;
  const recentCount = list.filter(
    (f) => f.user_id === userId && new Date(f.created_at).getTime() >= sinceMs
  ).length;
  if (recentCount >= 5) {
    throw new Error("وصلت للحد الأقصى للرسائل اليوم (٥ رسائل خلال ٢٤ ساعة).");
  }

  const item: UserFeedbackItem & { user_id: string } = {
    id: crypto.randomUUID(),
    user_id: userId,
    category,
    subject: cleanSub,
    message: cleanMsg,
    status: "new",
    page_path: pagePath ? pagePath.trim().slice(0, 200) : null,
    created_at: new Date().toISOString(),
  };

  list.push(item);
  db.feedback = list;
  writeDb(db);
  return item;
}
