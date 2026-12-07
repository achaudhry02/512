# SourceScout AI

Amazon FBA product research and wholesale sourcing. The demo runs with no API keys. Synthetic products are labeled DEMO and are not mixed into live provider results. Missing prices, sellers, fees, and matches stay unknown.

SourceScout never places purchase orders.

## Demo

```bash
npm install
npm run dev
```

Open http://localhost:3000 and continue as the demo researcher. Analyze `B0DEMO0001` to see a complete demo scenario, or `B0DEMO0009` to see unresolved fields.

Setup and deploy notes: [docs/SETUP.md](docs/SETUP.md), [docs/DEPLOY.md](docs/DEPLOY.md). Current scope: [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

## What the demo includes

- Dashboard, Product Hunter, ASIN Analyzer, Supplier Finder, Bulk Scanner, Comparison, Profit Calculator, History, Saved Opportunities, Monitoring, Supplier Directory, Settings, Subscription, and Admin.
- Modeled US FBA fees, ROI, margin, break-even, and 5/10/15/20 percent price-drop stress tests.
- Opportunity scores from 0 to 100. Critical gaps produce an incomplete score instead of a flattering number.
- Supplier match classes: exact, probable, questionable, and rejected.
- Offer count kept separate from unique sellers and from FBA sellers.
- CSV and XLSX catalog import, UPC check digits, and a cancellable scan queue.
- Charts of snapshots you record. Nothing is backfilled.
- A separate MCP server (`npm run mcp`) with the research tools. The site works without it.
- Free, Starter ($19.99), Pro ($39.99), and Business ($79.99) entitlements. Stripe checkout stays off until `BILLING_ENABLED=true` and the Stripe secrets are set.

## Optional credentials

See `.env.example`. DataForSEO is the live Amazon adapter. Without its login and password, the demo adapter is selected. SP-API, Rainforest, and OpenWeb Ninja are declared and fail closed.
