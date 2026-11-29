import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { SignInForm } from "@/features/auth/sign-in-form";
import { auth } from "@/server/auth";

export const dynamic = "force-dynamic";

export default async function SignInPage() {
  if (auth) {
    const session = await auth.api.getSession({ headers: await headers() });
    if (session) redirect("/");
  }
  return <SignInForm enabled={Boolean(auth)} />;
}
