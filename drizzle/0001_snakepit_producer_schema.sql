CREATE TABLE `snakepit_activity_logs` (
	`id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
  substr(hex(randomblob(2)), 2) || '-' || substr('89ab', (random() & 3) + 1, 1) ||
  substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))) NOT NULL,
	`level` text DEFAULT 'info' NOT NULL,
	`area` text DEFAULT 'app' NOT NULL,
	`message` text NOT NULL,
	`meta` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `snakepit_idx_activity_created` ON `snakepit_activity_logs` ("created_at" desc);--> statement-breakpoint
CREATE TABLE `snakepit_ai_endpoints` (
	`id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
  substr(hex(randomblob(2)), 2) || '-' || substr('89ab', (random() & 3) + 1, 1) ||
  substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))) NOT NULL,
	`kind` text DEFAULT 'execution' NOT NULL,
	`name` text NOT NULL,
	`base_url` text DEFAULT 'https://openrouter.ai/api/v1' NOT NULL,
	`model` text NOT NULL,
	`secret_name` text DEFAULT 'OPENROUTER_API_KEY' NOT NULL,
	`priority` integer DEFAULT 0 NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`deadline_ms` integer DEFAULT 120000 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `snakepit_ai_generation_cache` (
	`cache_key` text PRIMARY KEY NOT NULL,
	`prompt_key` text NOT NULL,
	`model` text NOT NULL,
	`input_hash` text NOT NULL,
	`input_summary` text,
	`output_json` text NOT NULL,
	`usage_json` text,
	`hits` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`expires_at` integer DEFAULT (cast(unixepoch('subsec', '+7 days') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `snakepit_ai_generation_cache_expires_idx` ON `snakepit_ai_generation_cache` (`expires_at`);--> statement-breakpoint
CREATE TABLE `snakepit_app_settings` (
	`id` text PRIMARY KEY DEFAULT 'default' NOT NULL,
	`tone` real DEFAULT 0.7 NOT NULL,
	`tone_preset` text DEFAULT 'equilibrado' NOT NULL,
	`banned_terms` text DEFAULT '[]' NOT NULL,
	`prompts` text DEFAULT '{}' NOT NULL,
	`onedrive_folder` text,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`box_root_folder_id` text,
	`box_root_label` text,
	`drive_root_folder_id` text,
	`drive_root_label` text,
	`use_clear_enhancement` integer DEFAULT true NOT NULL,
	`use_transcript_cuts` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE `snakepit_bgm_tracks` (
	`id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
  substr(hex(randomblob(2)), 2) || '-' || substr('89ab', (random() & 3) + 1, 1) ||
  substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))) NOT NULL,
	`name` text NOT NULL,
	`genres` text DEFAULT '[]' NOT NULL,
	`file_url` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`storage_path` text,
	`duration_seconds` real
);
--> statement-breakpoint
CREATE TABLE `snakepit_content_elements` (
	`id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
  substr(hex(randomblob(2)), 2) || '-' || substr('89ab', (random() & 3) + 1, 1) ||
  substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))) NOT NULL,
	`key` text NOT NULL,
	`label` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`input_type` text DEFAULT 'text' NOT NULL,
	`allow_multiple` integer DEFAULT false NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	CONSTRAINT "snakepit_content_elements_key_valid" CHECK("snakepit_content_elements"."key" GLOB '[a-z]*' AND "snakepit_content_elements"."key" NOT GLOB '*[^a-z0-9_]*'),
	CONSTRAINT "snakepit_content_elements_input_type_valid" CHECK("snakepit_content_elements"."input_type" IN ('text'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `snakepit_content_elements_key_unique` ON `snakepit_content_elements` (`key`);--> statement-breakpoint
CREATE TABLE `snakepit_editorial_queue_items` (
	`id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
  substr(hex(randomblob(2)), 2) || '-' || substr('89ab', (random() & 3) + 1, 1) ||
  substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))) NOT NULL,
	`queue_id` text NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`band` text NOT NULL,
	`album` text NOT NULL,
	`genre` text DEFAULT '' NOT NULL,
	`cover_url` text,
	`scheduled_date` text,
	`bgm_track_id` text,
	`is_reserve` integer DEFAULT false NOT NULL,
	`stage` text DEFAULT 'awaiting_pauta' NOT NULL,
	`step` text,
	`progress` integer DEFAULT 0 NOT NULL,
	`message` text,
	`blocked_reason` text,
	`error` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`is_date_locked` integer DEFAULT false NOT NULL,
	`is_weekly_summary` integer DEFAULT false NOT NULL,
	`summary_week_start` text,
	`episode_number` integer,
	`regen_checkpoint` text,
	FOREIGN KEY (`queue_id`) REFERENCES `snakepit_editorial_queues`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`bgm_track_id`) REFERENCES `snakepit_bgm_tracks`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `snakepit_idx_queue_items_queue` ON `snakepit_editorial_queue_items` (`queue_id`);--> statement-breakpoint
CREATE INDEX `snakepit_idx_queue_items_date` ON `snakepit_editorial_queue_items` (`scheduled_date`);--> statement-breakpoint
CREATE INDEX `snakepit_editorial_queue_items_summary_week_idx` ON `snakepit_editorial_queue_items` (`summary_week_start`) WHERE "snakepit_editorial_queue_items"."is_weekly_summary";--> statement-breakpoint
CREATE UNIQUE INDEX `snakepit_editorial_queue_items_program_episode_number_idx` ON `snakepit_editorial_queue_items` (`queue_id`,`episode_number`) WHERE "snakepit_editorial_queue_items"."episode_number" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `snakepit_editorial_queue_items_one_weekly_summary_idx` ON `snakepit_editorial_queue_items` (`summary_week_start`) WHERE "snakepit_editorial_queue_items"."is_weekly_summary" = 1 AND "snakepit_editorial_queue_items"."summary_week_start" IS NOT NULL;--> statement-breakpoint
CREATE TABLE `snakepit_editorial_queues` (
	`id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
  substr(hex(randomblob(2)), 2) || '-' || substr('89ab', (random() & 3) + 1, 1) ||
  substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))) NOT NULL,
	`name` text DEFAULT 'Fila editorial' NOT NULL,
	`start_date` text NOT NULL,
	`publish_days` text DEFAULT '[1,3,5]' NOT NULL,
	`auto_generate` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`title_template` text DEFAULT '{banda} — {album}' NOT NULL,
	`use_episode_number` integer DEFAULT false NOT NULL,
	`next_episode_number` integer DEFAULT 1 NOT NULL,
	`include_ficha` integer DEFAULT true NOT NULL,
	`prompts_override` text DEFAULT '{}' NOT NULL,
	`segway_intro` text DEFAULT '' NOT NULL,
	`segway_outro` text DEFAULT '' NOT NULL,
	`intro_audio_url` text,
	`outro_audio_url` text,
	`logo_url` text,
	`cover_label` text DEFAULT '' NOT NULL,
	`cover_color` text DEFAULT '#623367' NOT NULL,
	`cover_mode` text DEFAULT 'overlay' NOT NULL,
	`drive_subfolder` text,
	`bgm_required` integer DEFAULT true NOT NULL,
	`batch_input_mode` text DEFAULT 'band_album' NOT NULL,
	`lines_per_episode` integer DEFAULT 1 NOT NULL,
	`batch_element_id` text,
	`buffer_ready_target` integer DEFAULT 2 NOT NULL,
	`buffer_research_target` integer DEFAULT 2 NOT NULL,
	`auto_cover_on_save` integer DEFAULT true NOT NULL,
	`upload_final_to_drive` integer DEFAULT true NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`image_search_query` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`batch_element_id`) REFERENCES `snakepit_content_elements`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "snakepit_editorial_queues_episode_number_positive" CHECK("snakepit_editorial_queues"."next_episode_number" > 0),
	CONSTRAINT "snakepit_editorial_queues_cover_color_palette" CHECK("snakepit_editorial_queues"."cover_color" IN ('#623367', '#8589bb', '#38394c', '#e2d7d2', '#df757f')),
	CONSTRAINT "snakepit_editorial_queues_cover_mode_valid" CHECK("snakepit_editorial_queues"."cover_mode" IN ('overlay', 'clean'))
);
--> statement-breakpoint
CREATE TABLE `snakepit_episode_content_versions` (
	`id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
  substr(hex(randomblob(2)), 2) || '-' || substr('89ab', (random() & 3) + 1, 1) ||
  substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))) NOT NULL,
	`episode_id` text NOT NULL,
	`field` text NOT NULL,
	`content` text,
	`reason` text DEFAULT 'regenerate' NOT NULL,
	`trace_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `snakepit_episode_content_versions_ep_idx` ON `snakepit_episode_content_versions` (`episode_id`,`field`,"created_at" desc);--> statement-breakpoint
CREATE TABLE `snakepit_episodes` (
	`id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
  substr(hex(randomblob(2)), 2) || '-' || substr('89ab', (random() & 3) + 1, 1) ||
  substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))) NOT NULL,
	`queue_item_id` text,
	`title` text,
	`pauta` text,
	`description` text,
	`title_options` text DEFAULT '[]' NOT NULL,
	`mentioned_items` text,
	`cover_url` text,
	`research` text,
	`raw_url` text,
	`final_url` text,
	`spotify_url` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`box_folder_id` text,
	`box_folder_path` text,
	`drive_folder_id` text,
	`drive_folder_path` text,
	`is_locked` integer DEFAULT false NOT NULL,
	`ficha` text,
	`raw_urls` text DEFAULT '[]' NOT NULL,
	`description_image_url` text,
	`description_band_image_url` text,
	`description_cover_image_url` text,
	`spotify_conflict` integer DEFAULT false NOT NULL,
	`spotify_conflict_reason` text,
	`anchor_url` text,
	FOREIGN KEY (`queue_item_id`) REFERENCES `snakepit_editorial_queue_items`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `snakepit_idx_episodes_item` ON `snakepit_episodes` (`queue_item_id`);--> statement-breakpoint
CREATE TABLE `snakepit_job_control` (
	`id` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'idle' NOT NULL,
	`paused` integer DEFAULT false NOT NULL,
	`pause_reason` text,
	`lease_until` integer,
	`last_run_at` integer,
	`last_message` text,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `snakepit_job_secrets` (
	`name` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `snakepit_pipeline_trace_events` (
	`id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
  substr(hex(randomblob(2)), 2) || '-' || substr('89ab', (random() & 3) + 1, 1) ||
  substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))) NOT NULL,
	`trace_id` text NOT NULL,
	`seq` integer NOT NULL,
	`parent_seq` integer,
	`kind` text NOT NULL,
	`label` text NOT NULL,
	`status` text DEFAULT 'done' NOT NULL,
	`ms` integer DEFAULT 0 NOT NULL,
	`at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`data` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `snakepit_pipeline_trace_events_trace_id_seq_unique` ON `snakepit_pipeline_trace_events` (`trace_id`,`seq`);--> statement-breakpoint
CREATE TABLE `snakepit_pipeline_traces` (
	`trace_id` text PRIMARY KEY NOT NULL,
	`run_kind` text DEFAULT 'production' NOT NULL,
	`operation` text NOT NULL,
	`item_id` text,
	`label` text DEFAULT '' NOT NULL,
	`env` text,
	`build` text,
	`status` text DEFAULT 'running' NOT NULL,
	`config` text DEFAULT '{}' NOT NULL,
	`result` text,
	`telemetry_failures` integer DEFAULT 0 NOT NULL,
	`started_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`finished_at` integer
);
--> statement-breakpoint
CREATE INDEX `snakepit_pipeline_traces_item_idx` ON `snakepit_pipeline_traces` (`item_id`,"started_at" desc);--> statement-breakpoint
CREATE INDEX `snakepit_pipeline_traces_kind_idx` ON `snakepit_pipeline_traces` (`run_kind`,"started_at" desc);--> statement-breakpoint
CREATE TABLE `snakepit_program_elements` (
	`id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
  substr(hex(randomblob(2)), 2) || '-' || substr('89ab', (random() & 3) + 1, 1) ||
  substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))) NOT NULL,
	`queue_id` text NOT NULL,
	`element_id` text NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`required` integer DEFAULT false NOT NULL,
	`min_values` integer DEFAULT 0 NOT NULL,
	`max_values` integer,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`queue_id`) REFERENCES `snakepit_editorial_queues`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`element_id`) REFERENCES `snakepit_content_elements`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "snakepit_program_elements_min_valid" CHECK("snakepit_program_elements"."min_values" >= 0),
	CONSTRAINT "snakepit_program_elements_max_valid" CHECK("snakepit_program_elements"."max_values" IS NULL OR "snakepit_program_elements"."max_values" >= max(1, "snakepit_program_elements"."min_values"))
);
--> statement-breakpoint
CREATE INDEX `snakepit_program_elements_queue_position_idx` ON `snakepit_program_elements` (`queue_id`,`position`);--> statement-breakpoint
CREATE UNIQUE INDEX `snakepit_program_elements_queue_id_element_id_unique` ON `snakepit_program_elements` (`queue_id`,`element_id`);--> statement-breakpoint
CREATE TABLE `snakepit_program_pauta_blocks` (
	`id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
  substr(hex(randomblob(2)), 2) || '-' || substr('89ab', (random() & 3) + 1, 1) ||
  substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))) NOT NULL,
	`queue_id` text NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`kind` text DEFAULT 'ai' NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`collapsible` integer DEFAULT false NOT NULL,
	`prompt_key` text,
	`element_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`queue_id`) REFERENCES `snakepit_editorial_queues`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`element_id`) REFERENCES `snakepit_content_elements`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `snakepit_program_pauta_blocks_queue_position_idx` ON `snakepit_program_pauta_blocks` (`queue_id`,`position`);--> statement-breakpoint
CREATE TABLE `snakepit_queue_item_element_values` (
	`id` text PRIMARY KEY DEFAULT (lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' ||
  substr(hex(randomblob(2)), 2) || '-' || substr('89ab', (random() & 3) + 1, 1) ||
  substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6)))) NOT NULL,
	`item_id` text NOT NULL,
	`element_id` text NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`value` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsec') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`item_id`) REFERENCES `snakepit_editorial_queue_items`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`element_id`) REFERENCES `snakepit_content_elements`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `snakepit_queue_item_element_values_item_position_idx` ON `snakepit_queue_item_element_values` (`item_id`,`element_id`,`position`);--> statement-breakpoint
CREATE UNIQUE INDEX `snakepit_queue_item_element_values_item_id_element_id_position_unique` ON `snakepit_queue_item_element_values` (`item_id`,`element_id`,`position`);