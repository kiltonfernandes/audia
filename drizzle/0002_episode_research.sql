CREATE TABLE `episode_research` (
	`episode_id` text PRIMARY KEY NOT NULL,
	`search_query` text DEFAULT '' NOT NULL,
	`research_notes` text DEFAULT '' NOT NULL,
	`sources` text DEFAULT '' NOT NULL,
	`editorial_direction` text DEFAULT '' NOT NULL,
	`fact_sheet` text DEFAULT '' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`episode_id`) REFERENCES `episodes`(`id`) ON UPDATE no action ON DELETE cascade
);
