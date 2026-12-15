import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

// Load .env.local manually (zero extra dependencies)
const envPath = path.resolve(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local"
  );
  process.exit(1);
}

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function cairoDateOffset(daysFromToday) {
  const d = new Date(Date.now() + daysFromToday * 86400000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

const DEMO_USERS = [
  {
    email: "ahmed.alex@robaeya.test",
    password: "Password123!",
    fullName: "أحمد محمود",
  },
  {
    email: "youssef.alex@robaeya.test",
    password: "Password123!",
    fullName: "يوسف عبد الرحمن",
  },
  {
    email: "omar.alex@robaeya.test",
    password: "Password123!",
    fullName: "عمر حسن",
  },
  {
    email: "karim.alex@robaeya.test",
    password: "Password123!",
    fullName: "كريم طارق",
  },
  {
    email: "mostafa.alex@robaeya.test",
    password: "Password123!",
    fullName: "مصطفى إبراهيم",
  },
  {
    email: "tarek.alex@robaeya.test",
    password: "Password123!",
    fullName: "طارق سعيد",
  },
];

async function ensureUser({ email, password, fullName }) {
  const { data: created, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });

  if (!error && created.user) {
    await admin
      .from("profiles")
      .upsert({ id: created.user.id, full_name: fullName });
    return created.user.id;
  }

  // If user already exists, look them up
  const { data: listData, error: listError } =
    await admin.auth.admin.listUsers({ perPage: 200 });
  if (listError) throw listError;
  const existing = listData.users.find(
    (u) => u.email?.toLowerCase() === email.toLowerCase()
  );
  if (!existing) {
    throw error ?? new Error(`Failed to create or locate user ${email}`);
  }
  await admin
    .from("profiles")
    .upsert({ id: existing.id, full_name: fullName });
  return existing.id;
}

async function main() {
  console.log("Seeding realistic Alexandria test data into Supabase...");

  // Verify schema exists
  const { error: checkError } = await admin
    .from("groups")
    .select("id")
    .limit(1);
  if (checkError) {
    console.error("Schema check failed:", checkError.message);
    console.error(
      "Make sure you ran supabase/all_migrations.sql in Supabase SQL Editor first."
    );
    process.exit(1);
  }

  const userIds = [];
  for (const u of DEMO_USERS) {
    const id = await ensureUser(u);
    userIds.push(id);
  }

  // Clean up any previous seeded demo groups created by our demo users
  await admin.from("groups").delete().in("creator_id", userIds);

  const groupsToInsert = [
    {
      creator_id: userIds[0],
      event_date: cairoDateOffset(0), // Today
      prayer_time: "dhuhr",
      mosque_name: "مسجد القائد إبراهيم",
      mosque_address: "ميدان محطة الرمل، وسط الإسكندرية",
      mosque_osm_id: "way/seed-qaed-ibrahim",
      mosque_lat: 31.2016,
      mosque_lng: 29.9032,
      location: "SRID=4326;POINT(29.9032 31.2016)",
      max_members: 5,
      visibility: "public",
      invite_code: null,
      description:
        "نتجمع قبل صلاة الظهر بـ ١٥ دقيقة عند الباب البحري. بعد الجنازة نوزع وجبات إطعام حول محطة الرمل، ثم نزور مريضاً في مستشفى الميري القريب.",
      status: "active",
      extraMembers: [userIds[5]],
      comments: [
        {
          user_id: userIds[0],
          body: "السلام عليكم يا شباب، بإذن الله نبيت نية الصيام من الليلة ونتقابل عند الباب الرئيسي قبل الظهر بربع ساعة.",
        },
        {
          user_id: userIds[5],
          body: "وعليكم السلام، ممتاز جداً. أنا هجيب معايا ٥ وجبات جاهزة للإطعام بعد الصلاة إن شاء الله.",
        },
      ],
    },
    {
      creator_id: userIds[1],
      event_date: cairoDateOffset(1), // Tomorrow
      prayer_time: "asr",
      mosque_name: "مسجد المواساة",
      mosque_address: "طريق الحرية، الحضرة، الإسكندرية",
      mosque_osm_id: "way/seed-mowasah",
      mosque_lat: 31.2085,
      mosque_lng: 29.9275,
      location: "SRID=4326;POINT(29.9275 31.2085)",
      max_members: 4,
      visibility: "public",
      invite_code: null,
      description:
        "مسجد المواساة دائماً فيه جنازات بعد العصر. بعد الدفن نتوجه لإطعام المحتاجين في محيط الحضرة ثم عيادة مريض في مستشفى المواساة المجاور.",
      status: "active",
      extraMembers: [],
      comments: [
        {
          user_id: userIds[1],
          body: "بإذن الله التجمع عند الساحة الأمامية لمسجد المواساة قبل أذان العصر بـ ١٠ دقائق.",
        },
      ],
    },
    {
      creator_id: userIds[2],
      event_date: cairoDateOffset(2),
      prayer_time: "dhuhr",
      mosque_name: "مسجد سيدي جابر الشيخ",
      mosque_address: "شارع بورسعيد، سيدي جابر، الإسكندرية",
      mosque_osm_id: "way/seed-sidi-gaber",
      mosque_lat: 31.2244,
      mosque_lng: 29.9419,
      location: "SRID=4326;POINT(29.9419 31.2244)",
      max_members: 5,
      visibility: "public",
      invite_code: null,
      description:
        "نتقابل بعد صلاة الظهر مباشرة، نشارك في تشييع الجنازة، وبعدها نمر على مطعم خيري لتوزيع وجبات ثم عيادة مريض في مستشفى سيدي جابر.",
      status: "active",
      extraMembers: [],
      comments: [],
    },
    {
      creator_id: userIds[3],
      event_date: cairoDateOffset(1),
      prayer_time: "dhuhr",
      mosque_name: "مسجد شرق المدينة",
      mosque_address: "شارع خليل حمادة، سيدي بشر، الإسكندرية",
      mosque_osm_id: "way/seed-sharq-elmadina",
      mosque_lat: 31.2578,
      mosque_lng: 29.9854,
      location: "SRID=4326;POINT(29.9854 31.2578)",
      max_members: 3,
      visibility: "public",
      invite_code: null,
      description:
        "مجموعة لسكان شرق الإسكندرية (سيدي بشر وميامي). نبدأ بصلاة الظهر والجنازة ثم توزيع إطعام وعيادة مريض في مستشفى شرق المدينة القريب.",
      status: "active",
      extraMembers: [],
      comments: [],
    },
    {
      creator_id: userIds[4],
      event_date: cairoDateOffset(0),
      prayer_time: "asr",
      mosque_name: "مسجد أبو العباس المرسي",
      mosque_address: "ميدان المساجد، بحري، الإسكندرية",
      mosque_osm_id: "way/seed-abu-elabbas",
      mosque_lat: 31.2059,
      mosque_lng: 29.8825,
      location: "SRID=4326;POINT(29.8825 31.2059)",
      max_members: 5,
      visibility: "private",
      invite_code: "ALEX26",
      description:
        "مجموعة خاصة للأصدقاء في بحري — نبدأ بالعصر في ساحة المرسي أبو العباس ثم إطعام مساكين على الكورنيش وعيادة مريض قريب.",
      status: "active",
      extraMembers: [],
      comments: [
        {
          user_id: userIds[4],
          body: "أهلاً بكم في المجموعة الخاصة، كود الدعوة هو ALEX26 لمن يريد الانضمام.",
        },
      ],
    },
  ];

  for (const item of groupsToInsert) {
    const { extraMembers, comments, ...groupRow } = item;
    const { data: insertedGroup, error: groupErr } = await admin
      .from("groups")
      .insert(groupRow)
      .select("id, mosque_name, visibility, invite_code")
      .single();

    if (groupErr || !insertedGroup) {
      throw groupErr ?? new Error("Failed to insert group");
    }

    const memberRows = [
      { group_id: insertedGroup.id, user_id: item.creator_id, role: "creator" },
      ...extraMembers.map((uid) => ({
        group_id: insertedGroup.id,
        user_id: uid,
        role: "member",
      })),
    ];

    const { error: memErr } = await admin
      .from("group_members")
      .insert(memberRows);
    if (memErr) throw memErr;

    if (comments.length > 0) {
      const { error: commErr } = await admin.from("group_comments").insert(
        comments.map((c) => ({
          group_id: insertedGroup.id,
          user_id: c.user_id,
          body: c.body,
        }))
      );
      if (commErr) throw commErr;
    }

    console.log(
      `✓ Added [${insertedGroup.visibility}] ${insertedGroup.mosque_name}${
        insertedGroup.invite_code ? ` (code: ${insertedGroup.invite_code})` : ""
      }`
    );
  }

  console.log("\nDone! Alexandria seed data is ready.");
}

main().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});
