import { cookies } from "next/headers";
import { LOCAL_SESSION_COOKIE, localGetUserById } from "@/lib/local-store";

export async function getLocalSessionUser() {
  const cookieStore = await cookies();
  const uid = cookieStore.get(LOCAL_SESSION_COOKIE)?.value;
  return localGetUserById(uid);
}
