# Deploy

SourceScout is a Next.js app and can be deployed on Vercel.

## Environment

Set the variables in `.env.example` in the host's secret store. Leave provider and Stripe values empty for a demo deployment. The spend cap cannot be raised above $30 in the API, which keeps a personal research budget in range when a paid Amazon data provider is connected.

Cache product and offer calls for six hours, dedupe identical in-flight calls, and stop at the monthly quota for the signed-in tier. DataForSEO live pages are budgeted at about $0.005 each. Offers count as two pages because the product and seller endpoints are both requested.

## Database

Run `supabase/migrations/20261207000000_init.sql` in the Supabase SQL editor or with the Supabase CLI. The migration enables and forces row level security, indexes foreign keys, and stores roles in `public.users` rather than editable JWT metadata. New auth users receive a free, inactive subscription from a trigger.

The service role key bypasses RLS. Use it only on the server. The current request path still keeps demo research in process memory. Do not treat a configured Supabase project as durable storage until the repository write-through is finished.

## Billing

Leave `BILLING_ENABLED` unset or `false`. Checkout and the webhook both refuse to run. When you turn billing on, use a restricted Stripe key, set the webhook secret, and point the webhook at `/api/billing/webhook`. Fulfillment listens for `checkout.session.completed` and `checkout.session.async_payment_succeeded` only when `payment_status` is paid or no payment is required. The success page does not grant a tier.

## Security notes

- Imported CSV and XLSX files are limited to 2 MB and 2,000 rows. Formula prefixes are stripped and the text is stored as data.
- URL import allows https on port 443, blocks private and link-local addresses, blocks Amazon page URLs, refuses HTML, and re-checks redirects.
- Supplier notes are marked untrusted and are not inputs to the score or match class.
- Demo cookies are HMAC signed, httpOnly, and disabled when Supabase Auth is configured. The local fallback secret is for the labeled demo only. Set `DEMO_SESSION_SECRET` before exposing demo mode on a public host.
- There is no purchase automation.

## MCP

Run `npm run mcp` as a separate stdio process. It answers the research tools from the same domain code. It does not start the website, and the website does not call it.
