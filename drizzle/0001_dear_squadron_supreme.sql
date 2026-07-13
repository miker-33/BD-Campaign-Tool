CREATE TABLE `audit_events` (
	`id` text PRIMARY KEY NOT NULL,
	`campaign_id` text NOT NULL,
	`account_id` text NOT NULL,
	`contact_id` text,
	`field_changed` text NOT NULL,
	`previous_value` text NOT NULL,
	`new_value` text NOT NULL,
	`user_id` text NOT NULL,
	`source` text NOT NULL,
	`bulk_operation_id` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `campaign_contacts` ADD `callback_required` integer DEFAULT false NOT NULL;
