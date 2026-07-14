# BD Campaign Tool

A small desktop-first web app for telemarketing and business development campaigns.

## What v1 includes

- Campaign overview with goals, target market, script, key questions, qualification criteria, and SQL handoff instructions.
- One-contact-at-a-time calling console with account details, contact details, call history, notes, follow-up task entry, SQL creation, and quick result buttons.
- All-campaign caller leaderboard plus a campaign-level team dashboard with calls, connects, SQLs, follow-ups, and points.
- Training centre covering the calling workflow, KPI formulas, points scoring, SQL quality, and campaign features.
- Secure caller sign-in through the hosted ChatGPT identity flow, with caller attribution and sign-out.
- Contact database with search and status filtering.
- Sample users, campaign, accounts, contacts, call logs, follow-ups, and SQLs.
- Placeholder modules for future Salesforce, VoIP, and AI summary integrations.

## Recommended stack

This app uses the Sites React starter. The current prototype uses in-browser state and sample data. Authentication is provided by the Sites hosting layer; persistent shared campaign data is still a future integration.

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
pnpm run build:production
```

The separately hosted public review environment uses the same UI with deterministic sample data, no authentication, and disabled external writes. See [docs/production-review-deployments.md](docs/production-review-deployments.md) for its safety and publishing procedure.

## Intentionally left out of v1

- Live Salesforce integration
- Live RingCentral or VoIP integration
- Real AI calls
- Direct Microsoft Entra ID or Google Workspace tenant integration
- Persistent production database
- Advanced campaign administration
