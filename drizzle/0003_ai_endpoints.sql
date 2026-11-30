CREATE TABLE `ai_endpoints` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`model` text NOT NULL,
	`secret_name` text DEFAULT 'OPENROUTER_API_KEY' NOT NULL,
	`priority` integer DEFAULT 1 NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `ai_endpoints_owner_queue_idx` ON `ai_endpoints` (`owner_id`,`kind`,`priority`);