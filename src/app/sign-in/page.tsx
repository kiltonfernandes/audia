import { getTableName, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { SignInForm } from "@/features/auth/sign-in-form";
import { SetupNotice } from "@/features/auth/setup-notice";
import { auth, authSetupIssues } from "@/server/auth";
import { db } from "@/server/db";
import { schema } from "@/server/db/schema";

export const dynamic = "force-dynamic";

export default async function SignInPage() {
  if (!auth) return <SetupNotice variables={authSetupIssues} />;

  const databaseIssue = await getDatabaseIssue();
  if (databaseIssue) return <SetupNotice databaseIssue={databaseIssue} />;

  const session = await auth.api.getSession({ headers: await headers() });
  if (session) redirect("/");
  return <SignInForm />;
}

async function getDatabaseIssue() {
  try {
    const tables = Object.values(schema).map(getTableName);
    const matches = await db.all<{ name: string }>(sql`
      SELECT name FROM sqlite_schema
      WHERE type = 'table' AND name IN (${sql.join(tables.map((name) => sql`${name}`), sql`, `)})
    `);
    return matches.length < tables.length ? "unmigrated" : null;
  } catch {
    return "unreachable";
  }
}
