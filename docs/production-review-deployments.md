# Production and public review deployments

The BD Campaign Tool uses one repository and one shared `CampaignApp` component. Hosting selects the runtime mode; there is no review-only fork of the product UI.

Public review URL: <https://bd-campaign-review.reimer-mk.chatgpt.site>

## Deployment boundaries

| Deployment | App mode | Authentication | Data | External writes |
| --- | --- | --- | --- | --- |
| Protected production | `production` | Required | Production provider | Allowed by production adapters |
| Public review | `review` | Disabled | Deterministic fixtures | Disabled |

The public review Site must not have a D1 binding, production database URL, Salesforce secret, telephony secret, email key, webhook secret, or legacy demo-session secret. The Worker rejects a review request with `503` if a prohibited binding or secret is present.

Review behavior is intentionally browser-local. Calls are simulated, Salesforce is a disabled mock, notifications are simulated, and changes reset on refresh. The persistent review banner contains a role switcher and **Reset Review Data** control. The supplied roles are Review Admin, Campaign Owner, Caller One, Caller Two, and Follow-up Assignee.

## Build checks

Production:

```powershell
pnpm run build:production
```

Review:

```powershell
$env:APP_MODE="review"
$env:AUTH_ENABLED="false"
$env:DATA_PROVIDER="fixtures"
$env:EXTERNAL_WRITES_ENABLED="false"
pnpm run build:review
```

Run `pnpm test` before either deployment. The tests cover anonymous review access, direct-route refreshes, role fixtures, configuration guards, integration isolation, and protected production authentication.

## Hosted environment configuration

Protected production variables:

- `APP_MODE=production`
- `AUTH_ENABLED=true`
- `DATA_PROVIDER=production`
- `EXTERNAL_WRITES_ENABLED=true`
- `REVIEW_SITE_URL=<public review origin>`

Public review variables:

- `APP_MODE=review`
- `AUTH_ENABLED=false`
- `DATA_PROVIDER=fixtures`
- `EXTERNAL_WRITES_ENABLED=false`

The review Site has its own `.openai/hosting.review.json` project identifier and no database binding. Production retains `.openai/hosting.json` and its existing database binding.

## Publishing without drift

Both Sites deployments are saved from the same Git commit. A release is complete only when that exact commit has been pushed to both Sites source remotes and a version for each Site has been saved and deployed. The platform does not currently provide a single atomic dual-Site publish, so republishing is a deliberate two-target operation.

After deploying the review Site, verify its root and direct routes in a signed-out browser before changing the legacy `/demo` flow. Once review is confirmed, `/demo` and old `/demo/*` links redirect to `REVIEW_SITE_URL`; the old cookie/session implementation and hosted secret are removed.

## Legacy demo audit

The former demo session was not retained as dormant code. Its HMAC cookie module, entry/recovery page, demo data singleton, dashboard, retry control, and start/exit handlers were deleted. The Worker no longer accepts or injects `DEMO_SESSION_SECRET`. Only two lightweight compatibility handlers remain: `/demo` and `/demo/*`, both of which redirect to the verified review deployment without creating a cookie.

Rollback is performed independently by redeploying the previous healthy version on each Site. Record both version numbers in the release report.
