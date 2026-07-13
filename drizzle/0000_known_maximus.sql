CREATE TABLE `accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`salesforce_account_id` text,
	`name` text NOT NULL,
	`parent_account_id` text,
	`owner_id` text NOT NULL,
	`account_type` text,
	`industry` text,
	`phone` text,
	`website` text,
	`billing_street` text,
	`billing_city` text,
	`billing_province` text,
	`billing_postal_code` text,
	`billing_country` text,
	`shipping_street` text,
	`shipping_city` text,
	`shipping_province` text,
	`shipping_postal_code` text,
	`shipping_country` text,
	`description` text,
	`account_source` text,
	`created_by` text NOT NULL,
	`last_verified_at` text,
	`salesforce_sync_status` text DEFAULT 'Local Only' NOT NULL,
	`last_salesforce_sync_at` text,
	`possible_duplicate_of_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `call_activities` (
	`id` text PRIMARY KEY NOT NULL,
	`campaign_id` text NOT NULL,
	`account_id` text NOT NULL,
	`contact_id` text NOT NULL,
	`caller_id` text NOT NULL,
	`phone_type` text NOT NULL,
	`phone_number` text NOT NULL,
	`result` text NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `campaign_accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`campaign_id` text NOT NULL,
	`account_id` text NOT NULL,
	`assigned_user_id` text,
	`status` text DEFAULT 'Not started' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `campaign_contacts` (
	`id` text PRIMARY KEY NOT NULL,
	`campaign_id` text NOT NULL,
	`contact_id` text NOT NULL,
	`assigned_user_id` text,
	`status` text DEFAULT 'New' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `campaign_participants` (
	`id` text PRIMARY KEY NOT NULL,
	`campaign_id` text NOT NULL,
	`user_id` text NOT NULL,
	`participation_type` text NOT NULL,
	`can_receive_sqls` integer DEFAULT false NOT NULL,
	`can_receive_tasks` integer DEFAULT false NOT NULL,
	`can_assign_accounts` integer DEFAULT false NOT NULL,
	`can_assign_contacts` integer DEFAULT false NOT NULL,
	`included_in_caller_leaderboard` integer DEFAULT false NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `campaign_updates` (
	`id` text PRIMARY KEY NOT NULL,
	`campaign_id` text NOT NULL,
	`title` text NOT NULL,
	`message` text NOT NULL,
	`author_user_id` text NOT NULL,
	`category` text NOT NULL,
	`pinned` integer DEFAULT false NOT NULL,
	`edited_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `campaigns` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`target_market` text NOT NULL,
	`status` text NOT NULL,
	`expected_start_date` text,
	`start_date` text,
	`owner_id` text NOT NULL,
	`launch_notes` text DEFAULT '' NOT NULL,
	`locked` integer DEFAULT true NOT NULL,
	`product_sme_name` text,
	`product_sme_title` text,
	`product_sme_phone` text,
	`product_sme_email` text,
	`product_sme_availability` text,
	`product_sme_preferred_contact_method` text,
	`product_sme_notes` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `contacts` (
	`id` text PRIMARY KEY NOT NULL,
	`salesforce_contact_id` text,
	`account_id` text NOT NULL,
	`first_name` text NOT NULL,
	`middle_name` text,
	`last_name` text NOT NULL,
	`salutation` text,
	`job_title` text,
	`department` text,
	`email` text NOT NULL,
	`secondary_email` text,
	`office_phone` text,
	`office_extension` text,
	`direct_phone` text,
	`mobile_phone` text,
	`other_phone` text,
	`mailing_street` text,
	`mailing_city` text,
	`mailing_province` text,
	`mailing_postal_code` text,
	`mailing_country` text,
	`owner_id` text NOT NULL,
	`lead_source` text,
	`description` text,
	`do_not_call` integer DEFAULT false NOT NULL,
	`email_opt_out` integer DEFAULT false NOT NULL,
	`contact_status` text DEFAULT 'New' NOT NULL,
	`contact_source` text DEFAULT 'Manually Added' NOT NULL,
	`created_by` text NOT NULL,
	`last_verified_at` text,
	`salesforce_sync_status` text DEFAULT 'Local Only' NOT NULL,
	`last_salesforce_sync_at` text,
	`possible_duplicate_of_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `duplicate_flags` (
	`id` text PRIMARY KEY NOT NULL,
	`record_type` text NOT NULL,
	`record_id` text NOT NULL,
	`possible_match_id` text NOT NULL,
	`reason` text NOT NULL,
	`status` text DEFAULT 'Open' NOT NULL,
	`reviewed_by_user_id` text,
	`reviewed_at` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `record_assignments` (
	`id` text PRIMARY KEY NOT NULL,
	`campaign_id` text NOT NULL,
	`record_type` text NOT NULL,
	`record_id` text NOT NULL,
	`user_id` text NOT NULL,
	`assigned_by_user_id` text NOT NULL,
	`assigned_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `scheduled_callbacks` (
	`id` text PRIMARY KEY NOT NULL,
	`campaign_id` text NOT NULL,
	`account_id` text NOT NULL,
	`contact_id` text NOT NULL,
	`assigned_caller_id` text NOT NULL,
	`created_by_user_id` text NOT NULL,
	`call_activity_id` text,
	`callback_date` text NOT NULL,
	`callback_time` text,
	`phone_type` text NOT NULL,
	`phone_number` text NOT NULL,
	`reason` text NOT NULL,
	`previous_call_result` text NOT NULL,
	`previous_call_notes` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'Scheduled' NOT NULL,
	`completed_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sqls` (
	`id` text PRIMARY KEY NOT NULL,
	`campaign_id` text NOT NULL,
	`account_id` text NOT NULL,
	`contact_id` text NOT NULL,
	`created_by_user_id` text NOT NULL,
	`assigned_user_id` text NOT NULL,
	`opportunity_need` text NOT NULL,
	`relevant_product` text NOT NULL,
	`current_supplier` text,
	`timing` text NOT NULL,
	`agreed_next_step` text NOT NULL,
	`priority` text NOT NULL,
	`additional_notes` text DEFAULT '' NOT NULL,
	`required_task_id` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`task_type` text NOT NULL,
	`assigned_user_id` text NOT NULL,
	`created_by_user_id` text NOT NULL,
	`campaign_id` text NOT NULL,
	`account_id` text,
	`contact_id` text,
	`sql_id` text,
	`call_activity_id` text,
	`priority` text NOT NULL,
	`due_date` text NOT NULL,
	`status` text DEFAULT 'Open' NOT NULL,
	`completed_at` text,
	`completion_notes` text,
	`task_location` text DEFAULT 'Local App' NOT NULL,
	`salesforce_task_id` text,
	`salesforce_sync_status` text DEFAULT 'Local Only' NOT NULL,
	`last_salesforce_sync_at` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`role` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);