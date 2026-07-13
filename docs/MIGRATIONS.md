# Database migration and rollback

## Apply

The additive migration is `drizzle/0000_known_maximus.sql`. Deploying through Sites packages this migration with the application and applies it to the bound `DB` database. For local development, run the standard Drizzle/Cloudflare migration command for the project environment after confirming the target database.

The migration creates new workflow tables only. It contains no `DROP`, `DELETE`, table rebuild, or destructive update statements.

## Rollback

Application rollback is preferred: redeploy the immediately previous Sites version. The new tables are backward-compatible and may remain in place without affecting the prior application.

If database objects must be removed later, first export the database, confirm no production records depend on the new phase, and then drop the new tables in reverse dependency order: `duplicate_flags`, `record_assignments`, `campaign_updates`, `scheduled_callbacks`, `tasks`, `sqls`, `call_activities`, `campaign_contacts`, `campaign_accounts`, `contacts`, `accounts`, `campaign_participants`, `campaigns`, `users`.

Do not run the table-removal rollback against production merely to roll back application code.
