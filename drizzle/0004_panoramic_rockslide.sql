PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_campaign_imports` (
	`id` text PRIMARY KEY NOT NULL,
	`campaign_id` text NOT NULL,
	`source_file_name` text NOT NULL,
	`source_file_size` integer DEFAULT 0 NOT NULL,
	`source_row_count` integer NOT NULL,
	`imported_row_count` integer NOT NULL,
	`processed_row_count` integer DEFAULT 0 NOT NULL,
	`excluded_row_count` integer NOT NULL,
	`warning_count` integer NOT NULL,
	`warning_rows` integer DEFAULT 0 NOT NULL,
	`failed_rows` integer DEFAULT 0 NOT NULL,
	`duplicate_account_count` integer NOT NULL,
	`duplicate_contact_count` integer NOT NULL,
	`unique_account_count` integer DEFAULT 0 NOT NULL,
	`accounts_consolidated` integer DEFAULT 0 NOT NULL,
	`existing_accounts_matched` integer DEFAULT 0 NOT NULL,
	`contacts_imported` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'Uploaded' NOT NULL,
	`requested_status` text DEFAULT 'Draft' NOT NULL,
	`last_error` text,
	`imported_by` text NOT NULL,
	`completed_at` text,
	`created_at` text NOT NULL,
	`updated_at` text DEFAULT '' NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_campaign_imports`("id", "campaign_id", "source_file_name", "source_file_size", "source_row_count", "imported_row_count", "processed_row_count", "excluded_row_count", "warning_count", "warning_rows", "failed_rows", "duplicate_account_count", "duplicate_contact_count", "unique_account_count", "accounts_consolidated", "existing_accounts_matched", "contacts_imported", "status", "requested_status", "last_error", "imported_by", "completed_at", "created_at", "updated_at") SELECT "id", "campaign_id", "source_file_name", "source_file_size", "source_row_count", "imported_row_count", "processed_row_count", "excluded_row_count", "warning_count", "warning_rows", "failed_rows", "duplicate_account_count", "duplicate_contact_count", "unique_account_count", "accounts_consolidated", "existing_accounts_matched", "contacts_imported", "status", "requested_status", "last_error", "imported_by", "completed_at", "created_at", "updated_at" FROM `campaign_imports`;--> statement-breakpoint
DROP TABLE `campaign_imports`;--> statement-breakpoint
ALTER TABLE `__new_campaign_imports` RENAME TO `campaign_imports`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE TABLE `__new_sqls` (
	`id` text PRIMARY KEY NOT NULL,
	`campaign_id` text NOT NULL,
	`account_id` text NOT NULL,
	`contact_id` text NOT NULL,
	`created_by_user_id` text NOT NULL,
	`assigned_user_id` text NOT NULL,
	`opportunity_need` text,
	`relevant_product` text,
	`current_supplier` text,
	`timing` text,
	`agreed_next_step` text,
	`priority` text NOT NULL,
	`additional_notes` text DEFAULT '' NOT NULL,
	`required_task_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_sqls`("id", "campaign_id", "account_id", "contact_id", "created_by_user_id", "assigned_user_id", "opportunity_need", "relevant_product", "current_supplier", "timing", "agreed_next_step", "priority", "additional_notes", "required_task_id", "created_at", "updated_at") SELECT "id", "campaign_id", "account_id", "contact_id", "created_by_user_id", "assigned_user_id", "opportunity_need", "relevant_product", "current_supplier", "timing", "agreed_next_step", "priority", "additional_notes", "required_task_id", "created_at", "updated_at" FROM `sqls`;--> statement-breakpoint
DROP TABLE `sqls`;--> statement-breakpoint
ALTER TABLE `__new_sqls` RENAME TO `sqls`;