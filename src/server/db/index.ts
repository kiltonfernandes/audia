import "server-only";

import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";

import * as schema from "./schema";

const configuredUrl = process.env.TURSO_DATABASE_URL;
const localUrl = "file:.local/audia.db";

if (!configuredUrl && process.env.NODE_ENV === "development") {
  mkdirSync(join(process.cwd(), ".local"), { recursive: true });
}

export const isTursoConfigured = Boolean(configuredUrl && process.env.TURSO_AUTH_TOKEN);
export const canUseDatabase = isTursoConfigured || process.env.NODE_ENV === "development";

const client = createClient({
  url: configuredUrl ?? (process.env.NODE_ENV === "development" ? localUrl : "file::memory:"),
  authToken: process.env.TURSO_AUTH_TOKEN,
});

export const db = drizzle({ client, schema });
