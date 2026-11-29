import "server-only";

import { headers } from "next/headers";
import { auth } from "@/server/auth";

export async function getCurrentUser() {
  if (!auth) return null;
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user ?? null;
}

export async function getCurrentUserId() {
  return (await getCurrentUser())?.id ?? null;
}
