# BD Campaign Tool

A small desktop-first web app for telemarketing and business development campaigns.

## What v1 includes

- Campaign overview with goals, target market, script, key questions, qualification criteria, and SQL handoff instructions.
- One-contact-at-a-time calling console with account details, contact details, call history, notes, follow-up task entry, SQL creation, and quick result buttons.
- Team dashboard with calls completed, connects, voicemails, skips, SQLs, open follow-ups, and a points leaderboard.
- Contact database with search and status filtering.
- Sample users, campaign, accounts, contacts, call logs, follow-ups, and SQLs.
- Placeholder modules for future Salesforce, VoIP, and AI summary integrations.

## Recommended stack

This app uses the Sites React starter. For a beginner, React is a practical choice here because the interface is interactive but still easy to keep in a few readable files. The first version uses in-browser state and sample data, so there is no database server or login system to understand yet.

## Data model

- `users`
- `campaigns`
- `accounts`
- `contacts`
- `callLogs`
- `followUpTasks`
- `salesQualifiedLeads`

The v1 sample records live in `app/lib/sampleData.ts`.

## Future integration locations

- Salesforce CSV/API sync: `app/lib/integrations.ts`
- RingCentral or other VoIP click-to-call: `app/lib/integrations.ts`
- Real AI contact summary generation: `app/lib/integrations.ts`

## Run locally

Install dependencies, then start the dev server:

```bash
pnpm install
pnpm dev
```

Build for production:

```bash
pnpm build
```

## Intentionally left out of v1

- Live Salesforce integration
- Live RingCentral or VoIP integration
- Real AI calls
- Authentication and permissions
- Persistent production database
- Advanced campaign administration
