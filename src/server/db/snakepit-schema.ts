import { desc, sql } from "drizzle-orm";
import { check, index, integer, real, sqliteTable, text, unique, uniqueIndex } from "drizzle-orm/sqlite-core";

// Snakepit Producer Room table definitions at commit 9127bab (migrations and public database types).
// The prefix keeps source relations intact alongside Audia's own tables.
const uuid = sql`(lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
  substr(hex(randomblob(2)), 2) || '-' || substr('89ab', (random() & 3) + 1, 1) ||
  substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))))`;
const now = sql`(cast(unixepoch('subsec') * 1000 as integer))`;
const nextWeek = sql`(cast(unixepoch('subsec', '+7 days') * 1000 as integer))`;

export const snakepitContentElements = sqliteTable(
  "snakepit_content_elements",
  {
    id: text("id").primaryKey().notNull().default(uuid),
    key: text("key").notNull().unique(),
    label: text("label").notNull(),
    description: text("description").notNull().default(""),
    inputType: text("input_type").notNull().default("text"),
    allowMultiple: integer("allow_multiple", { mode: "boolean" }).notNull().default(false),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(now),
  },
  (table) => [
    check("snakepit_content_elements_key_valid", sql`${table.key} GLOB '[a-z]*' AND ${table.key} NOT GLOB '*[^a-z0-9_]*'`),
    check("snakepit_content_elements_input_type_valid", sql`${table.inputType} IN ('text')`),
  ],
);

export const snakepitBgmTracks = sqliteTable(
  "snakepit_bgm_tracks",
  {
    id: text("id").primaryKey().notNull().default(uuid),
    name: text("name").notNull(),
    genres: text("genres", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    fileUrl: text("file_url"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(now),
    storagePath: text("storage_path"),
    durationSeconds: real("duration_seconds"),
  },
);

export const snakepitEditorialQueues = sqliteTable(
  "snakepit_editorial_queues",
  {
    id: text("id").primaryKey().notNull().default(uuid),
    name: text("name").notNull().default("Fila editorial"),
    startDate: text("start_date").notNull(),
    publishDays: text("publish_days", { mode: "json" }).$type<number[]>().notNull().default(sql`'[1,3,5]'`),
    autoGenerate: integer("auto_generate", { mode: "boolean" }).notNull().default(true),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(now),
    isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
    titleTemplate: text("title_template").notNull().default("{banda} — {album}"),
    useEpisodeNumber: integer("use_episode_number", { mode: "boolean" }).notNull().default(false),
    nextEpisodeNumber: integer("next_episode_number").notNull().default(1),
    includeFicha: integer("include_ficha", { mode: "boolean" }).notNull().default(true),
    promptsOverride: text("prompts_override", { mode: "json" }).notNull().default(sql`'{}'`),
    segwayIntro: text("segway_intro").notNull().default(""),
    segwayOutro: text("segway_outro").notNull().default(""),
    introAudioUrl: text("intro_audio_url"),
    outroAudioUrl: text("outro_audio_url"),
    logoUrl: text("logo_url"),
    coverLabel: text("cover_label").notNull().default(""),
    coverColor: text("cover_color").notNull().default("#623367"),
    coverMode: text("cover_mode").notNull().default("overlay"),
    driveSubfolder: text("drive_subfolder"),
    bgmRequired: integer("bgm_required", { mode: "boolean" }).notNull().default(true),
    batchInputMode: text("batch_input_mode").notNull().default("band_album"),
    linesPerEpisode: integer("lines_per_episode").notNull().default(1),
    batchElementId: text("batch_element_id").references(() => snakepitContentElements.id, { onDelete: "set null" }),
    bufferReadyTarget: integer("buffer_ready_target").notNull().default(2),
    bufferResearchTarget: integer("buffer_research_target").notNull().default(2),
    autoCoverOnSave: integer("auto_cover_on_save", { mode: "boolean" }).notNull().default(true),
    uploadFinalToDrive: integer("upload_final_to_drive", { mode: "boolean" }).notNull().default(true),
    position: integer("position").notNull().default(0),
    imageSearchQuery: text("image_search_query").notNull().default(""),
  },
  (table) => [
    check("snakepit_editorial_queues_episode_number_positive", sql`${table.nextEpisodeNumber} > 0`),
    check("snakepit_editorial_queues_cover_color_palette", sql`${table.coverColor} IN ('#623367', '#8589bb', '#38394c', '#e2d7d2', '#df757f')`),
    check("snakepit_editorial_queues_cover_mode_valid", sql`${table.coverMode} IN ('overlay', 'clean')`),
  ],
);

export const snakepitEditorialQueueItems = sqliteTable(
  "snakepit_editorial_queue_items",
  {
    id: text("id").primaryKey().notNull().default(uuid),
    queueId: text("queue_id").notNull().references(() => snakepitEditorialQueues.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    band: text("band").notNull(),
    album: text("album").notNull(),
    genre: text("genre").notNull().default(""),
    coverUrl: text("cover_url"),
    scheduledDate: text("scheduled_date"),
    bgmTrackId: text("bgm_track_id").references(() => snakepitBgmTracks.id, { onDelete: "set null" }),
    isReserve: integer("is_reserve", { mode: "boolean" }).notNull().default(false),
    stage: text("stage").notNull().default("awaiting_pauta"),
    step: text("step"),
    progress: integer("progress").notNull().default(0),
    message: text("message"),
    blockedReason: text("blocked_reason"),
    error: text("error"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(now),
    isDateLocked: integer("is_date_locked", { mode: "boolean" }).notNull().default(false),
    isWeeklySummary: integer("is_weekly_summary", { mode: "boolean" }).notNull().default(false),
    summaryWeekStart: text("summary_week_start"),
    episodeNumber: integer("episode_number"),
    regenCheckpoint: text("regen_checkpoint", { mode: "json" }),
  },
  (table) => [
    index("snakepit_idx_queue_items_queue").on(table.queueId),
    index("snakepit_idx_queue_items_date").on(table.scheduledDate),
    index("snakepit_editorial_queue_items_summary_week_idx").on(table.summaryWeekStart).where(sql`${table.isWeeklySummary}`),
    uniqueIndex("snakepit_editorial_queue_items_program_episode_number_idx").on(table.queueId, table.episodeNumber).where(sql`${table.episodeNumber} IS NOT NULL`),
    uniqueIndex("snakepit_editorial_queue_items_one_weekly_summary_idx").on(table.summaryWeekStart).where(sql`${table.isWeeklySummary} = 1 AND ${table.summaryWeekStart} IS NOT NULL`),
  ],
);

export const snakepitEpisodes = sqliteTable(
  "snakepit_episodes",
  {
    id: text("id").primaryKey().notNull().default(uuid),
    queueItemId: text("queue_item_id").references(() => snakepitEditorialQueueItems.id, { onDelete: "cascade" }),
    title: text("title"),
    pauta: text("pauta"),
    description: text("description"),
    titleOptions: text("title_options", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    mentionedItems: text("mentioned_items"),
    coverUrl: text("cover_url"),
    research: text("research"),
    rawUrl: text("raw_url"),
    finalUrl: text("final_url"),
    spotifyUrl: text("spotify_url"),
    status: text("status").notNull().default("draft"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(now),
    boxFolderId: text("box_folder_id"),
    boxFolderPath: text("box_folder_path"),
    driveFolderId: text("drive_folder_id"),
    driveFolderPath: text("drive_folder_path"),
    isLocked: integer("is_locked", { mode: "boolean" }).notNull().default(false),
    ficha: text("ficha"),
    rawUrls: text("raw_urls", { mode: "json" }).notNull().default(sql`'[]'`),
    descriptionImageUrl: text("description_image_url"),
    descriptionBandImageUrl: text("description_band_image_url"),
    descriptionCoverImageUrl: text("description_cover_image_url"),
    spotifyConflict: integer("spotify_conflict", { mode: "boolean" }).notNull().default(false),
    spotifyConflictReason: text("spotify_conflict_reason"),
    anchorUrl: text("anchor_url"),
  },
  (table) => [
    index("snakepit_idx_episodes_item").on(table.queueItemId),
  ],
);

export const snakepitAiEndpoints = sqliteTable(
  "snakepit_ai_endpoints",
  {
    id: text("id").primaryKey().notNull().default(uuid),
    kind: text("kind").notNull().default("execution"),
    name: text("name").notNull(),
    baseUrl: text("base_url").notNull().default("https://openrouter.ai/api/v1"),
    model: text("model").notNull(),
    secretName: text("secret_name").notNull().default("OPENROUTER_API_KEY"),
    priority: integer("priority").notNull().default(0),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(now),
    deadlineMs: integer("deadline_ms").notNull().default(120000),
  },
);

export const snakepitAppSettings = sqliteTable(
  "snakepit_app_settings",
  {
    id: text("id").primaryKey().notNull().default("default"),
    tone: real("tone").notNull().default(0.7),
    tonePreset: text("tone_preset").notNull().default("equilibrado"),
    bannedTerms: text("banned_terms", { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`),
    prompts: text("prompts", { mode: "json" }).notNull().default(sql`'{}'`),
    onedriveFolder: text("onedrive_folder"),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(now),
    boxRootFolderId: text("box_root_folder_id"),
    boxRootLabel: text("box_root_label"),
    driveRootFolderId: text("drive_root_folder_id"),
    driveRootLabel: text("drive_root_label"),
    useClearEnhancement: integer("use_clear_enhancement", { mode: "boolean" }).notNull().default(true),
    useTranscriptCuts: integer("use_transcript_cuts", { mode: "boolean" }).notNull().default(false),
  },
);

export const snakepitActivityLogs = sqliteTable(
  "snakepit_activity_logs",
  {
    id: text("id").primaryKey().notNull().default(uuid),
    level: text("level").notNull().default("info"),
    area: text("area").notNull().default("app"),
    message: text("message").notNull(),
    meta: text("meta", { mode: "json" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
  },
  (table) => [
    index("snakepit_idx_activity_created").on(desc(table.createdAt)),
  ],
);

export const snakepitJobControl = sqliteTable(
  "snakepit_job_control",
  {
    id: text("id").primaryKey().notNull(),
    status: text("status").notNull().default("idle"),
    paused: integer("paused", { mode: "boolean" }).notNull().default(false),
    pauseReason: text("pause_reason"),
    leaseUntil: integer("lease_until", { mode: "timestamp_ms" }),
    lastRunAt: integer("last_run_at", { mode: "timestamp_ms" }),
    lastMessage: text("last_message"),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(now),
  },
);

export const snakepitJobSecrets = sqliteTable(
  "snakepit_job_secrets",
  {
    name: text("name").primaryKey().notNull(),
    value: text("value").notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(now),
  },
);

export const snakepitAiGenerationCache = sqliteTable(
  "snakepit_ai_generation_cache",
  {
    cacheKey: text("cache_key").primaryKey().notNull(),
    promptKey: text("prompt_key").notNull(),
    model: text("model").notNull(),
    inputHash: text("input_hash").notNull(),
    inputSummary: text("input_summary", { mode: "json" }),
    outputJson: text("output_json", { mode: "json" }).notNull(),
    usageJson: text("usage_json", { mode: "json" }),
    hits: integer("hits").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull().default(nextWeek),
  },
  (table) => [
    index("snakepit_ai_generation_cache_expires_idx").on(table.expiresAt),
  ],
);

export const snakepitProgramElements = sqliteTable(
  "snakepit_program_elements",
  {
    id: text("id").primaryKey().notNull().default(uuid),
    queueId: text("queue_id").notNull().references(() => snakepitEditorialQueues.id, { onDelete: "cascade" }),
    elementId: text("element_id").notNull().references(() => snakepitContentElements.id, { onDelete: "restrict" }),
    position: integer("position").notNull().default(0),
    required: integer("required", { mode: "boolean" }).notNull().default(false),
    minValues: integer("min_values").notNull().default(0),
    maxValues: integer("max_values"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(now),
  },
  (table) => [
    index("snakepit_program_elements_queue_position_idx").on(table.queueId, table.position),
    unique("snakepit_program_elements_queue_id_element_id_unique").on(table.queueId, table.elementId),
    check("snakepit_program_elements_min_valid", sql`${table.minValues} >= 0`),
    check("snakepit_program_elements_max_valid", sql`${table.maxValues} IS NULL OR ${table.maxValues} >= max(1, ${table.minValues})`),
  ],
);

export const snakepitQueueItemElementValues = sqliteTable(
  "snakepit_queue_item_element_values",
  {
    id: text("id").primaryKey().notNull().default(uuid),
    itemId: text("item_id").notNull().references(() => snakepitEditorialQueueItems.id, { onDelete: "cascade" }),
    elementId: text("element_id").notNull().references(() => snakepitContentElements.id, { onDelete: "restrict" }),
    position: integer("position").notNull().default(0),
    value: text("value").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(now),
  },
  (table) => [
    index("snakepit_queue_item_element_values_item_position_idx").on(table.itemId, table.elementId, table.position),
    unique("snakepit_queue_item_element_values_item_id_element_id_position_unique").on(table.itemId, table.elementId, table.position),
  ],
);

export const snakepitProgramPautaBlocks = sqliteTable(
  "snakepit_program_pauta_blocks",
  {
    id: text("id").primaryKey().notNull().default(uuid),
    queueId: text("queue_id").notNull().references(() => snakepitEditorialQueues.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    kind: text("kind").notNull().default("ai"),
    title: text("title").notNull().default(""),
    enabled: integer("enabled", { mode: "boolean" }).notNull().default(true),
    collapsible: integer("collapsible", { mode: "boolean" }).notNull().default(false),
    promptKey: text("prompt_key"),
    elementId: text("element_id").references(() => snakepitContentElements.id, { onDelete: "cascade" }),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(now),
  },
  (table) => [
    index("snakepit_program_pauta_blocks_queue_position_idx").on(table.queueId, table.position),
  ],
);

export const snakepitPipelineTraces = sqliteTable(
  "snakepit_pipeline_traces",
  {
    traceId: text("trace_id").primaryKey().notNull(),
    runKind: text("run_kind").notNull().default("production"),
    operation: text("operation").notNull(),
    itemId: text("item_id"),
    label: text("label").notNull().default(""),
    env: text("env"),
    build: text("build"),
    status: text("status").notNull().default("running"),
    config: text("config", { mode: "json" }).notNull().default(sql`'{}'`),
    result: text("result", { mode: "json" }),
    telemetryFailures: integer("telemetry_failures").notNull().default(0),
    startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull().default(now),
    finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    index("snakepit_pipeline_traces_item_idx").on(table.itemId, desc(table.startedAt)),
    index("snakepit_pipeline_traces_kind_idx").on(table.runKind, desc(table.startedAt)),
  ],
);

export const snakepitPipelineTraceEvents = sqliteTable(
  "snakepit_pipeline_trace_events",
  {
    id: text("id").primaryKey().notNull().default(uuid),
    traceId: text("trace_id").notNull(),
    seq: integer("seq").notNull(),
    parentSeq: integer("parent_seq"),
    kind: text("kind").notNull(),
    label: text("label").notNull(),
    status: text("status").notNull().default("done"),
    ms: integer("ms").notNull().default(0),
    at: integer("at", { mode: "timestamp_ms" }).notNull().default(now),
    data: text("data", { mode: "json" }),
  },
  (table) => [
    unique("snakepit_pipeline_trace_events_trace_id_seq_unique").on(table.traceId, table.seq),
  ],
);

export const snakepitEpisodeContentVersions = sqliteTable(
  "snakepit_episode_content_versions",
  {
    id: text("id").primaryKey().notNull().default(uuid),
    episodeId: text("episode_id").notNull(),
    field: text("field").notNull(),
    content: text("content"),
    reason: text("reason").notNull().default("regenerate"),
    traceId: text("trace_id"),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(now),
  },
  (table) => [
    index("snakepit_episode_content_versions_ep_idx").on(table.episodeId, table.field, desc(table.createdAt)),
  ],
);
