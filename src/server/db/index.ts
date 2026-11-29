import "server-only";

import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";

import * as schema from "./schema";

const configuredUrl = process.env.TURSO_DATABASE_URL?.trim();
const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
const localUrl = "file:.local/audia.db";
const isDevelopment = process.env.NODE_ENV === "development";
const isLocalFile = isDevelopment && (!configuredUrl || configuredUrl.startsWith("file:"));
const url = configuredUrl || (isLocalFile ? localUrl : "");

if (isLocalFile && url === localUrl) {
  mkdirSync(join(process.cwd(), ".local"), { recursive: true });
}

const parsedUrl = URL.canParse(url) ? new URL(url) : null;
const isRemote = parsedUrl && ["libsql:", "https:", "http:", "wss:", "ws:"].includes(parsedUrl.protocol) && parsedUrl.hostname;
export const databaseSetupIssues: string[] = [];

if (!isLocalFile) {
  if (!isRemote) databaseSetupIssues.push("TURSO_DATABASE_URL");
  if (!authToken) databaseSetupIssues.push("TURSO_AUTH_TOKEN");
}

const client = createClient({
  url: databaseSetupIssues.length === 0 ? url : "file::memory:",
  authToken: isRemote && authToken ? authToken : undefined,
});

export const db = drizzle({ client, schema });
