import { mkdirSync } from "node:fs";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
dotenv.config();

const url = process.env.TURSO_DATABASE_URL ?? "file:.local/audia.db";
if (url.startsWith("file:") && !url.startsWith("file::memory:")) {
  mkdirSync(".local", { recursive: true });
}
