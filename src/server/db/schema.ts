import { relations } from "drizzle-orm";
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

const createdAt = () => integer("created_at", { mode: "timestamp_ms" }).notNull();
const updatedAt = () => integer("updated_at", { mode: "timestamp_ms" }).notNull();

// Better Auth tables. Keep the public field names aligned with its Drizzle adapter.
export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" }).notNull().default(false),
  image: text("image"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = sqliteTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_idx").on(table.userId)],
);

export const account = sqliteTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: integer("access_token_expires_at", { mode: "timestamp_ms" }),
    refreshTokenExpiresAt: integer("refresh_token_expires_at", { mode: "timestamp_ms" }),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("account_user_idx").on(table.userId)],
);

export const verification = sqliteTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const programs = sqliteTable(
  "programs",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    startDate: text("start_date").notNull(),
    weekdays: text("weekdays", { mode: "json" }).$type<number[]>().notNull(),
    intro: text("intro").notNull().default(""),
    outro: text("outro").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("programs_owner_idx").on(table.ownerId)],
);

export const programBlocks = sqliteTable(
  "program_blocks",
  {
    id: text("id").primaryKey(),
    programId: text("program_id").notNull().references(() => programs.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    title: text("title").notNull(),
    prompt: text("prompt").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("program_blocks_program_idx").on(table.programId, table.position)],
);

export const episodes = sqliteTable(
  "episodes",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    programId: text("program_id").notNull().references(() => programs.id, { onDelete: "cascade" }),
    episodeNumber: integer("episode_number").notNull(),
    topicType: text("topic_type", { enum: ["album", "news"] }).notNull(),
    band: text("band"),
    album: text("album"),
    news: text("news"),
    newsUrl: text("news_url"),
    title: text("title").notNull(),
    productionDate: text("production_date").notNull(),
    currentStage: text("current_stage", { enum: ["pauta", "recording", "editing", "publication", "done"] })
      .notNull()
      .default("pauta"),
    descriptionHtml: text("description_html").notNull().default(""),
    mentionedHtml: text("mentioned_html").notNull().default(""),
    pautaDocument: text("pauta_document").notNull().default(""),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("episodes_owner_date_idx").on(table.ownerId, table.productionDate),
    index("episodes_program_idx").on(table.programId),
    uniqueIndex("episodes_program_number_unique").on(table.programId, table.episodeNumber),
  ],
);

export const episodeStageHistory = sqliteTable(
  "episode_stage_history",
  {
    id: text("id").primaryKey(),
    episodeId: text("episode_id").notNull().references(() => episodes.id, { onDelete: "cascade" }),
    stage: text("stage", { enum: ["pauta", "recording", "editing", "publication"] }).notNull(),
    position: integer("position").notNull(),
    enteredAt: integer("entered_at", { mode: "timestamp_ms" }).notNull(),
    completedAt: integer("completed_at", { mode: "timestamp_ms" }),
  },
  (table) => [index("episode_stage_history_idx").on(table.episodeId, table.position)],
);

export const episodeResearch = sqliteTable("episode_research", {
  episodeId: text("episode_id").primaryKey().notNull().references(() => episodes.id, { onDelete: "cascade" }),
  searchQuery: text("search_query").notNull().default(""),
  researchNotes: text("research_notes").notNull().default(""),
  sources: text("sources").notNull().default(""),
  editorialDirection: text("editorial_direction").notNull().default(""),
  factSheet: text("fact_sheet").notNull().default(""),
  updatedAt: updatedAt(),
});

export const episodeAssets = sqliteTable(
  "episode_assets",
  {
    id: text("id").primaryKey(),
    episodeId: text("episode_id").notNull().references(() => episodes.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["cover", "description_logo", "description_band", "description_cover", "raw_audio", "final_audio"] }).notNull(),
    url: text("url").notNull(),
    storageKey: text("storage_key"),
    altText: text("alt_text").notNull().default(""),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("episode_assets_episode_idx").on(table.episodeId, table.position)],
);

export const episodePublications = sqliteTable(
  "episode_publications",
  {
    id: text("id").primaryKey(),
    episodeId: text("episode_id").notNull().references(() => episodes.id, { onDelete: "cascade" }),
    platform: text("platform").notNull(),
    url: text("url"),
    publishedAt: integer("published_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("episode_publications_episode_idx").on(table.episodeId)],
);

export const mcpApiKeys = sqliteTable(
  "mcp_api_keys",
  {
    id: text("id").primaryKey(),
    ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    tokenPrefix: text("token_prefix").notNull(),
    createdAt: createdAt(),
    lastUsedAt: integer("last_used_at", { mode: "timestamp_ms" }),
    revokedAt: integer("revoked_at", { mode: "timestamp_ms" }),
  },
  (table) => [index("mcp_api_keys_owner_idx").on(table.ownerId)],
);

export const aiEndpoints = sqliteTable(
  "ai_endpoints",
  {
    id: text("id").primaryKey().notNull(),
    ownerId: text("owner_id").notNull().references(() => user.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: ["research", "execution"] }).notNull(),
    name: text("name").notNull(),
    model: text("model").notNull(),
    secretName: text("secret_name").notNull().default("OPENROUTER_API_KEY"),
    priority: integer("priority").notNull().default(1),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("ai_endpoints_owner_queue_idx").on(table.ownerId, table.kind, table.priority)],
);

export const programsRelations = relations(programs, ({ many, one }) => ({
  owner: one(user, { fields: [programs.ownerId], references: [user.id] }),
  blocks: many(programBlocks),
  episodes: many(episodes),
}));

export const programBlocksRelations = relations(programBlocks, ({ one }) => ({
  program: one(programs, { fields: [programBlocks.programId], references: [programs.id] }),
}));

export const episodesRelations = relations(episodes, ({ many, one }) => ({
  program: one(programs, { fields: [episodes.programId], references: [programs.id] }),
  owner: one(user, { fields: [episodes.ownerId], references: [user.id] }),
  stageHistory: many(episodeStageHistory),
  assets: many(episodeAssets),
  publications: many(episodePublications),
}));

export const episodeStageHistoryRelations = relations(episodeStageHistory, ({ one }) => ({
  episode: one(episodes, { fields: [episodeStageHistory.episodeId], references: [episodes.id] }),
}));

export const episodeAssetsRelations = relations(episodeAssets, ({ one }) => ({
  episode: one(episodes, { fields: [episodeAssets.episodeId], references: [episodes.id] }),
}));

export const episodePublicationsRelations = relations(episodePublications, ({ one }) => ({
  episode: one(episodes, { fields: [episodePublications.episodeId], references: [episodes.id] }),
}));

export const authSchema = { user, session, account, verification };
export const schema = {
  ...authSchema,
  programs,
  programBlocks,
  episodes,
  episodeResearch,
  episodeStageHistory,
  episodeAssets,
  episodePublications,
  mcpApiKeys,
  aiEndpoints,
};
