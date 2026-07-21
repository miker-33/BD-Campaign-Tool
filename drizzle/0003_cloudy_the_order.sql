ALTER TABLE `campaign_imports` ADD `source_file_size` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `campaign_imports` ADD `processed_row_count` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `campaign_imports` ADD `warning_rows` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `campaign_imports` ADD `failed_rows` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `campaign_imports` ADD `unique_account_count` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `campaign_imports` ADD `accounts_consolidated` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `campaign_imports` ADD `existing_accounts_matched` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `campaign_imports` ADD `contacts_imported` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `campaign_imports` ADD `status` text DEFAULT 'Uploaded' NOT NULL;--> statement-breakpoint
ALTER TABLE `campaign_imports` ADD `requested_status` text DEFAULT 'Draft' NOT NULL;--> statement-breakpoint
ALTER TABLE `campaign_imports` ADD `last_error` text;--> statement-breakpoint
ALTER TABLE `campaign_imports` ADD `completed_at` text;--> statement-breakpoint
ALTER TABLE `campaign_imports` ADD `updated_at` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `accounts` ADD `normalized_name` text;--> statement-breakpoint
ALTER TABLE `accounts` ADD `website_domain` text;--> statement-breakpoint
ALTER TABLE `campaign_import_rows` ADD `row_key` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `campaign_import_rows` ADD `account_key` text;--> statement-breakpoint
ALTER TABLE `campaign_import_rows` ADD `contact_key` text;--> statement-breakpoint
ALTER TABLE `campaign_import_rows` ADD `row_status` text DEFAULT 'Pending' NOT NULL;--> statement-breakpoint
ALTER TABLE `campaign_import_rows` ADD `import_error` text;--> statement-breakpoint
ALTER TABLE `campaign_import_rows` ADD `matched_existing_account` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `campaign_import_rows` ADD `possible_duplicate_contact` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `campaign_import_rows` ADD `updated_at` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `contacts` ADD `normalized_email` text;--> statement-breakpoint
ALTER TABLE `contacts` ADD `import_match_key` text;
