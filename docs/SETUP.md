# Local setup

## Requirements

- Node.js 22
- npm

## Run the demo

```bash
npm install
npm run dev
```

Open http://localhost:3000 and choose **Continue as demo researcher**. Every synthetic product is branded DEMO. The app does not call Amazon, DataForSEO, Stripe, or Supabase in this mode.

The sample wholesale file is `examples/demo-wholesale.csv`. Upload it on Bulk Catalog Scanner. The unknown UPC stays unknown.

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

`npm run mcp` starts the separate MCP server on stdin/stdout. The website does not need it.

## Optional credentials

Copy `.env.example` to `.env.local`. Secrets are read on the server only. Do not put provider or Stripe secrets in `NEXT_PUBLIC_` variables.

| Variable | Effect when set |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase Auth replaces the demo cookie. Apply `supabase/migrations/20261207000000_init.sql` first. |
| `DATAFORSEO_LOGIN` and `DATAFORSEO_PASSWORD` | Live Amazon Merchant API. Missing response fields stay unknown. Demo rows are not mixed in. |
| `BILLING_ENABLED=true` plus `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and price ids | Checkout can be created. Otherwise billing routes return 409. |

SP-API, Rainforest, and OpenWeb Ninja env names are reserved. Those adapters fail closed until a connection is implemented.
