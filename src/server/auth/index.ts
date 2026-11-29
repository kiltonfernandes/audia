import "server-only";

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

import { canUseDatabase, db } from "@/server/db";
import { authSchema } from "@/server/db/schema";

const localDevelopmentSecret = "audia-local-development-secret-change-before-deploy-32chars";
const secret = process.env.BETTER_AUTH_SECRET ?? (process.env.NODE_ENV === "development" ? localDevelopmentSecret : undefined);

export const auth = canUseDatabase && secret
  ? betterAuth({
      appName: "Audia",
      baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
      secret,
      database: drizzleAdapter(db, {
        provider: "sqlite",
        schema: authSchema,
      }),
      emailAndPassword: {
        enabled: true,
        minPasswordLength: 12,
        maxPasswordLength: 128,
      },
      trustedOrigins: [
        "http://localhost:3000",
        ...(process.env.BETTER_AUTH_URL ? [process.env.BETTER_AUTH_URL] : []),
      ],
    })
  : null;
