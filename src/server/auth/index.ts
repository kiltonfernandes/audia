import "server-only";

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { after } from "next/server";

import { databaseSetupIssues, db } from "@/server/db";
import { authSchema } from "@/server/db/schema";
import { passwordResetEmailEnabled, sendPasswordResetEmail } from "./password-reset-email";

const localDevelopmentSecret = "audia-local-development-secret-change-before-deploy-32chars";
const isDevelopment = process.env.NODE_ENV === "development";
const secret = process.env.BETTER_AUTH_SECRET?.trim() || (isDevelopment ? localDevelopmentSecret : undefined);

const deploymentHost = process.env.VERCEL_URL;
const canonicalHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const vercelHost = process.env.VERCEL_ENV === "preview" ? deploymentHost : canonicalHost || deploymentHost;
const configuredUrl = process.env.BETTER_AUTH_URL?.trim() || (vercelHost ? `https://${vercelHost}` : undefined);
const parsedUrl = configuredUrl && URL.canParse(configuredUrl) ? new URL(configuredUrl) : null;
const baseURL = (parsedUrl && ["http:", "https:"].includes(parsedUrl.protocol) ? parsedUrl.origin : undefined)
  ?? (isDevelopment ? "http://localhost:3000" : undefined);

export const authSetupIssues = [
  ...databaseSetupIssues,
  ...(!secret ? ["BETTER_AUTH_SECRET"] : []),
  ...(!baseURL ? ["BETTER_AUTH_URL"] : []),
];

export const auth = authSetupIssues.length === 0 && secret && baseURL
  ? betterAuth({
      appName: "Audia",
      baseURL,
      secret,
      database: drizzleAdapter(db, {
        provider: "sqlite",
        schema: authSchema,
      }),
      emailAndPassword: {
        enabled: true,
        minPasswordLength: 12,
        maxPasswordLength: 128,
        resetPasswordTokenExpiresIn: 30 * 60,
        revokeSessionsOnPasswordReset: true,
        sendResetPassword: passwordResetEmailEnabled ? async ({ user, url }) => {
          after(() => sendPasswordResetEmail(user.email, url));
        } : undefined,
      },
      trustedOrigins: [
        ...(isDevelopment ? ["http://localhost:3000"] : []),
        ...[deploymentHost, process.env.VERCEL_BRANCH_URL].filter(Boolean).map((host) => `https://${host}`),
      ],
    })
  : null;
