# Implementation status

## Done

- Next.js, TypeScript, Tailwind, Vitest, Playwright, Zod, Recharts, and a separate MCP server.
- Demo session (researcher and admin) and Supabase Auth clients. Demo sign-in is refused when Supabase env vars are set.
- SQL migration for every requested table, with RLS forced, foreign-key indexes, and user isolation. Roles are not read from editable JWT metadata.
- Demo catalog of synthetic DEMO products. Live adapter responses are not filled from that catalog.
- DataForSEO Merchant API adapter for product search, ASIN, and sellers. It maps only returned fields. The demo adapter is the default without credentials.
- SP-API, Rainforest, OpenWeb Ninja, and manual adapters exist as fail-closed interfaces.
- Provider cache, in-flight dedupe, per-minute limit, monthly quota, spend cap, and exponential backoff.
- Profit calculator: referral, fulfillment, storage, inbound, ROI, margin, break-even, and 5/10/15/20 percent stress tests. Unknown inputs leave the result incomplete.
- Opportunity score weights: demand 20, competition 15, profitability 25, price fit 10, reviews 8, offer health 7, brand 8, logistics 7. Bands are excellent 85–100, strong 70–84, moderate 55–69, weak 40–54, avoid 0–39.
- Purchase-ready is blocked when match, eligibility, listing-level sales, or essential profit is unresolved. A passing synthetic scenario is labeled demo and is not a buy instruction.
- Supplier match classes and guards for identifier conflicts, brand conflicts, pack or variation mismatches, hazardous rows, and Amazon listing URLs.
- UPC/GTIN check digits and catalog matching without guessing.
- CSV and XLSX import with a 2 MB and 2,000 row cap, formula stripping, and URL import SSRF checks.
- Bulk scan jobs with retry, progress, cancel, resume, and a spend cap.
- Product Hunter filters, comparison, and CSV export.
- Snapshots written only when a product is analyzed. History charts for 7/30/90/180/365 days. No fabricated pre-tracking series.
- Sales estimates: synthetic figures are labeled; a bought-past-month badge fills only the conservative case; uncalibrated BSR stays unavailable.
- In-app alerts. No purchasing and no outbound email.
- Plan entitlements and an admin usage view. Stripe code exists and stays inactive.
- Dashboard product cards that render without ChatGPT.

## Remaining

- Persist research rows through the Supabase service role. Auth can be configured, but saves, scans, and snapshots still live in process memory.
- Connect SP-API Product Fees, Rainforest, and OpenWeb Ninja. Until then those providers return not configured.
- User-supplied BSR calibration is supported by the estimator and is not loaded from a hosted table.
- Stripe customer portal, invoice history, and writing `subscriptions` from the webhook.
- Email delivery for alerts.
- A durable worker process. Scans advance in the request that creates, polls, cancels, or resumes them.

## Blockers

- This environment has no Supabase project, so the migration was not applied to a live database.
- `npm audit` reports critical advisories in Vitest and tinypool. They are dev dependencies and are not shipped in the production server.
- No DataForSEO, SP-API, Rainforest, OpenWeb Ninja, or Stripe secrets are configured. Live calls were not exercised.

## Assumptions

- Fee amounts are a documented modeled US schedule (`us-fba-modeled-2025-10`), not an Amazon fee preview. Live, non-demo purchase-ready results stay blocked until a real fee preview exists.
- One month of non-peak standard-size storage is allocated to each unit when dimensions are known.
- Grocery referral is 8 percent at or under $15 and 15 percent above that. Unlisted categories stay unknown.
- "Prefer established brands" and "prefer small and light" are warnings and hunter filters. They do not invent brand age.
- The personal spend cap cannot be set above $30.
- Demo ASINs and UPCs are synthetic identifiers, not live marketplace ids.
- Offer count, unique sellers, and FBA sellers are separate. A missing seller id makes the unique counts unknown.

## Required credentials

None for the demo. Optional: Supabase URL and publishable key, DataForSEO login and password, and Stripe keys only if billing is explicitly enabled. See `.env.example`.
