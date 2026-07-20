CREATE TABLE `campaign_import_rows` (
	`id` text PRIMARY KEY NOT NULL,
	`import_id` text NOT NULL,
	`source_row_number` integer NOT NULL,
	`account_id` text,
	`contact_id` text,
	`source_data` text NOT NULL,
	`issues` text DEFAULT '[]' NOT NULL,
	`excluded` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `campaign_imports` (
	`id` text PRIMARY KEY NOT NULL,
	`campaign_id` text NOT NULL,
	`source_file_name` text NOT NULL,
	`source_row_count` integer NOT NULL,
	`imported_row_count` integer NOT NULL,
	`excluded_row_count` integer NOT NULL,
	`warning_count` integer NOT NULL,
	`duplicate_account_count` integer NOT NULL,
	`duplicate_contact_count` integer NOT NULL,
	`imported_by` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `campaign_status_history` (
	`id` text PRIMARY KEY NOT NULL,
	`campaign_id` text NOT NULL,
	`previous_status` text,
	`new_status` text NOT NULL,
	`changed_by` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `campaigns` ADD `description` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `campaigns` ADD `division` text DEFAULT 'Other' NOT NULL;--> statement-breakpoint
ALTER TABLE `campaigns` ADD `objective` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `campaigns` ADD `product_focus` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `campaigns` ADD `target_customer` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `campaigns` ADD `end_date` text;--> statement-breakpoint
ALTER TABLE `campaigns` ADD `instructions` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `campaigns` ADD `created_by` text DEFAULT 'system' NOT NULL;--> statement-breakpoint
ALTER TABLE `campaigns` ADD `status_changed_by` text DEFAULT 'system' NOT NULL;--> statement-breakpoint
ALTER TABLE `campaigns` ADD `status_changed_at` text DEFAULT '' NOT NULL;