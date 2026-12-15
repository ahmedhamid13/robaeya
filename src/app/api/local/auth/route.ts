import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import {
  LOCAL_SESSION_COOKIE,
  localGetUserById,
  localSignIn,
  localSignUp,
  localUpdateProfile,
} from "@/lib/local-store";

export async function POST(request: Request) {
  if (!IS_LOCAL_MODE) {
    return NextResponse.json({ error: "Not enabled" }, { status: 404 });
  }

  try {
    const body = (await request.json()) as {
      action: "signin" | "signup" | "signout" | "updateProfile";
      email?: string;
      password?: string;
      fullName?: string;
      countryCode?: string;
      phone?: string | null;
    };

    const cookieStore = await cookies();

    if (body.action === "signout") {
      cookieStore.delete(LOCAL_SESSION_COOKIE);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "updateProfile") {
      const uid = cookieStore.get(LOCAL_SESSION_COOKIE)?.value;
      const current = localGetUserById(uid);
      if (!current) {
        return NextResponse.json({ error: "غير مسجل الدخول." }, { status: 401 });
      }
      const updated = localUpdateProfile(
        current.id,
        body.fullName ?? "",
        body.countryCode,
        body.phone
      );
      return NextResponse.json({ user: updated });
    }

    let user;
    if (body.action === "signup") {
      user = localSignUp(
        body.fullName ?? "",
        body.email ?? "",
        body.password ?? "",
        body.countryCode ?? "EG",
        body.phone
      );
    } else {
      user = localSignIn(body.email ?? "", body.password ?? "");
    }

    cookieStore.set(LOCAL_SESSION_COOKIE, user.id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });

    return NextResponse.json({
      user: { id: user.id, full_name: user.full_name, email: user.email },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "حدث خطأ غير متوقع." },
      { status: 400 }
    );
  }
}
