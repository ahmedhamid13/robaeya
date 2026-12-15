import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import {
  LOCAL_SESSION_COOKIE,
  localDeleteAccount,
  localGetUserById,
  localRequestPasswordReset,
  localResetPassword,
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
      action:
        | "signin"
        | "signup"
        | "signout"
        | "updateProfile"
        | "deleteAccount"
        | "requestReset"
        | "resetPassword";
      email?: string;
      password?: string;
      token?: string;
      fullName?: string;
      countryCode?: string;
      phone?: string | null;
    };

    const cookieStore = await cookies();

    if (body.action === "signout") {
      cookieStore.delete(LOCAL_SESSION_COOKIE);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "deleteAccount") {
      const uid = cookieStore.get(LOCAL_SESSION_COOKIE)?.value;
      const current = localGetUserById(uid);
      if (!current) {
        return NextResponse.json({ error: "غير مسجل الدخول." }, { status: 401 });
      }
      localDeleteAccount(current.id);
      cookieStore.delete(LOCAL_SESSION_COOKIE);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "requestReset") {
      const { token } = localRequestPasswordReset(body.email ?? "");
      return NextResponse.json({
        ok: true,
        localResetPath:
          process.env.NODE_ENV !== "production" && token
            ? `/reset-password?token=${token}`
            : null,
      });
    }

    if (body.action === "resetPassword") {
      const user = localResetPassword(body.token ?? "", body.password ?? "");
      cookieStore.set(LOCAL_SESSION_COOKIE, user.id, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
      return NextResponse.json({
        ok: true,
        user: { id: user.id, full_name: user.full_name, email: user.email },
      });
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
      const { password: _omittedPassword, ...safeUser } = updated;
      void _omittedPassword;
      return NextResponse.json({ user: safeUser });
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
    } else if (body.action === "signin") {
      user = localSignIn(body.email ?? "", body.password ?? "");
    } else {
      return NextResponse.json({ error: "إجراء غير صالح." }, { status: 400 });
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
