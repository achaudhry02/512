-- SourceScout AI initial schema.
-- User isolation is enforced with RLS. Role lives in public.users, not in editable JWT metadata.

create schema if not exists private;

create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.users
    where id = (select auth.uid())
      and role = 'admin'
  );
$$;

revoke all on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated;

create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_settings (
  user_id uuid primary key references public.users (id) on delete cascade,
  min_price numeric(12,2) not null default 12,
  max_price numeric(12,2) not null default 60,
  min_monthly_sales integer not null default 300,
  min_fba_sellers integer not null default 2,
  max_fba_sellers integer not null default 8,
  min_profit numeric(12,2) not null default 3,
  min_roi numeric(8,4) not null default 0.3500,
  min_margin numeric(8,4) not null default 0.2000,
  prefer_established_brands boolean not null default true,
  prefer_small_light boolean not null default true,
  exclude_amazon_retail boolean not null default true,
  require_nonhazardous boolean not null default true,
  require_us_wholesale boolean not null default true,
  spend_cap_usd numeric(12,4) not null default 25 check (spend_cap_usd >= 0 and spend_cap_usd <= 30),
  updated_at timestamptz not null default now()
);

create table public.products (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  asin text,
  parent_asin text,
  title text not null,
  brand text,
  category text,
  image_url text,
  source text not null check (source in ('demo', 'dataforseo', 'spapi', 'rainforest', 'openwebninja', 'manual', 'user')),
  synthetic boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_user_id_idx on public.products (user_id);
create unique index products_user_asin_uidx on public.products (user_id, asin) where asin is not null;

create table public.product_identifiers (
  id bigint generated always as identity primary key,
  product_id bigint not null references public.products (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  id_type text not null check (id_type in ('asin', 'upc', 'ean', 'isbn', 'mpn')),
  id_value text not null,
  unique (user_id, id_type, id_value)
);
create index product_identifiers_user_id_idx on public.product_identifiers (user_id);
create index product_identifiers_product_id_idx on public.product_identifiers (product_id);

create table public.product_variations (
  id bigint generated always as identity primary key,
  product_id bigint not null references public.products (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  asin text,
  attributes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index product_variations_user_id_idx on public.product_variations (user_id);
create index product_variations_product_id_idx on public.product_variations (product_id);

create table public.product_snapshots (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  product_id bigint references public.products (id) on delete set null,
  asin text not null,
  captured_at timestamptz not null default now(),
  price numeric(12,2),
  offer_count integer,
  unique_seller_count integer,
  fba_seller_count integer,
  monthly_sales integer,
  sales_grain text not null check (sales_grain in ('listing', 'variation', 'parent', 'unknown')),
  source text not null,
  synthetic boolean not null default false,
  payload jsonb not null default '{}'::jsonb
);
create index product_snapshots_user_id_idx on public.product_snapshots (user_id, asin, captured_at);
create index product_snapshots_product_id_idx on public.product_snapshots (product_id);

create table public.amazon_offers (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  snapshot_id bigint not null references public.product_snapshots (id) on delete cascade,
  seller_id text,
  seller_name text,
  fulfillment text not null check (fulfillment in ('FBA', 'FBM', 'AMAZON', 'unknown')),
  price numeric(12,2),
  condition text,
  synthetic boolean not null default false
);
create index amazon_offers_user_id_idx on public.amazon_offers (user_id);
create index amazon_offers_snapshot_id_idx on public.amazon_offers (snapshot_id);

create table public.sellers (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  seller_external_id text not null,
  name text,
  unique (user_id, seller_external_id)
);
create index sellers_user_id_idx on public.sellers (user_id);

create table public.suppliers (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  name text not null,
  website text,
  country text,
  contact_email text,
  moq integer,
  years_in_business integer,
  authorized_distributor boolean,
  synthetic boolean not null default false,
  created_at timestamptz not null default now()
);
create index suppliers_user_id_idx on public.suppliers (user_id);

create table public.supplier_products (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  supplier_id bigint not null references public.suppliers (id) on delete cascade,
  title text not null,
  brand text,
  upc text,
  pack_quantity integer,
  size_label text,
  color text,
  wholesale_cost numeric(12,2),
  currency text not null default 'USD',
  product_url text,
  synthetic boolean not null default false
);
create index supplier_products_user_id_idx on public.supplier_products (user_id);
create index supplier_products_supplier_id_idx on public.supplier_products (supplier_id);

create table public.supplier_verifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  supplier_id bigint not null references public.suppliers (id) on delete cascade,
  status text not null check (status in ('unverified', 'partial', 'verified', 'rejected')),
  checked_at timestamptz,
  method text,
  evidence jsonb not null default '{}'::jsonb
);
create index supplier_verifications_user_id_idx on public.supplier_verifications (user_id);
create index supplier_verifications_supplier_id_idx on public.supplier_verifications (supplier_id);

create table public.supplier_product_matches (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  product_id bigint references public.products (id) on delete cascade,
  supplier_product_id bigint not null references public.supplier_products (id) on delete cascade,
  match_class text not null check (match_class in ('exact', 'probable', 'questionable', 'rejected')),
  reasons jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index supplier_product_matches_user_id_idx on public.supplier_product_matches (user_id);
create index supplier_product_matches_product_id_idx on public.supplier_product_matches (product_id);
create index supplier_product_matches_supplier_product_id_idx on public.supplier_product_matches (supplier_product_id);

create table public.fee_estimates (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  product_id bigint references public.products (id) on delete set null,
  asin text,
  referral_cents integer,
  fulfillment_cents integer,
  storage_cents integer,
  closing_cents integer,
  inbound_cents integer,
  model_version text not null,
  source text not null,
  complete boolean not null,
  created_at timestamptz not null default now()
);
create index fee_estimates_user_id_idx on public.fee_estimates (user_id);
create index fee_estimates_product_id_idx on public.fee_estimates (product_id);

create table public.sales_estimates (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  product_id bigint references public.products (id) on delete set null,
  asin text,
  grain text not null check (grain in ('listing', 'variation', 'parent', 'unknown')),
  conservative integer,
  expected integer,
  optimistic integer,
  confidence text not null,
  methodology text not null,
  status text not null check (status in ('synthetic', 'badge_only', 'calibrated', 'broad', 'unavailable')),
  synthetic boolean not null default false,
  created_at timestamptz not null default now()
);
create index sales_estimates_user_id_idx on public.sales_estimates (user_id);
create index sales_estimates_product_id_idx on public.sales_estimates (product_id);

create table public.profitability_calculations (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  product_id bigint references public.products (id) on delete set null,
  price_cents integer,
  cost_cents integer,
  fee_cents integer,
  net_cents integer,
  roi numeric(12,4),
  margin numeric(12,4),
  break_even_cents integer,
  complete boolean not null,
  stress jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index profitability_calculations_user_id_idx on public.profitability_calculations (user_id);
create index profitability_calculations_product_id_idx on public.profitability_calculations (product_id);

create table public.opportunity_scores (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  product_id bigint references public.products (id) on delete set null,
  score integer check (score is null or (score >= 0 and score <= 100)),
  band text,
  complete boolean not null,
  missing jsonb not null default '[]'::jsonb,
  breakdown jsonb not null default '{}'::jsonb,
  purchase_ready boolean not null default false,
  blocks jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index opportunity_scores_user_id_idx on public.opportunity_scores (user_id);
create index opportunity_scores_product_id_idx on public.opportunity_scores (product_id);

create table public.saved_products (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  product_id bigint references public.products (id) on delete set null,
  asin text not null,
  note text,
  created_at timestamptz not null default now(),
  unique (user_id, asin)
);
create index saved_products_user_id_idx on public.saved_products (user_id);
create index saved_products_product_id_idx on public.saved_products (product_id);

create table public.tracked_products (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  asin text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, asin)
);
create index tracked_products_user_id_idx on public.tracked_products (user_id);

create table public.catalog_uploads (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  filename text not null,
  byte_size integer not null check (byte_size >= 0 and byte_size <= 2000000),
  row_count integer not null,
  source text not null check (source in ('upload', 'url')),
  created_at timestamptz not null default now()
);
create index catalog_uploads_user_id_idx on public.catalog_uploads (user_id);

create table public.catalog_scan_jobs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  upload_id bigint references public.catalog_uploads (id) on delete set null,
  status text not null check (status in ('queued', 'running', 'paused', 'completed', 'failed', 'cancelled')),
  cursor_index integer not null default 0,
  attempts_on_current integer not null default 0,
  max_attempts integer not null default 3,
  spend_usd numeric(12,4) not null default 0,
  spend_cap_usd numeric(12,4) not null,
  cancel_requested boolean not null default false,
  error text,
  next_attempt_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index catalog_scan_jobs_user_id_idx on public.catalog_scan_jobs (user_id);
create index catalog_scan_jobs_upload_id_idx on public.catalog_scan_jobs (upload_id);

create table public.catalog_scan_results (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  job_id bigint not null references public.catalog_scan_jobs (id) on delete cascade,
  row_index integer not null,
  status text not null,
  asin text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index catalog_scan_results_user_id_idx on public.catalog_scan_results (user_id);
create index catalog_scan_results_job_id_idx on public.catalog_scan_results (job_id);

create table public.research_jobs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  kind text not null,
  status text not null,
  payload jsonb not null default '{}'::jsonb,
  attempts integer not null default 0,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index research_jobs_user_id_idx on public.research_jobs (user_id);

create table public.alerts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  asin text not null,
  alert_type text not null,
  threshold numeric(12,4) not null,
  enabled boolean not null default true,
  last_triggered_at timestamptz,
  created_at timestamptz not null default now()
);
create index alerts_user_id_idx on public.alerts (user_id, asin);

create table public.api_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  provider text not null,
  operation text not null,
  cost_usd numeric(12,6) not null default 0 check (cost_usd >= 0),
  cached boolean not null default false,
  synthetic boolean not null default false,
  created_at timestamptz not null default now()
);
create index api_usage_user_id_idx on public.api_usage (user_id, created_at);

create table public.subscriptions (
  user_id uuid primary key references public.users (id) on delete cascade,
  tier text not null default 'free' check (tier in ('free', 'starter', 'pro', 'business')),
  status text not null default 'inactive' check (status in ('inactive', 'trialing', 'active', 'past_due', 'canceled')),
  billing_active boolean not null default false,
  stripe_customer_id text,
  stripe_subscription_id text,
  current_period_end timestamptz,
  updated_at timestamptz not null default now()
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  action text not null,
  entity text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_user_id_idx on public.audit_logs (user_id, created_at);

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, email, display_name)
  values (new.id, new.email, split_part(coalesce(new.email, 'member'), '@', 1));
  insert into public.user_settings (user_id) values (new.id);
  insert into public.subscriptions (user_id, tier, status, billing_active)
  values (new.id, 'free', 'inactive', false);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create or replace function private.record_api_usage(
  p_provider text,
  p_operation text,
  p_cost numeric,
  p_cached boolean,
  p_synthetic boolean
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not authenticated';
  end if;
  if p_cost < 0 then
    raise exception 'cost cannot be negative';
  end if;
  insert into public.api_usage (user_id, provider, operation, cost_usd, cached, synthetic)
  values ((select auth.uid()), p_provider, p_operation, p_cost, p_cached, p_synthetic);
end;
$$;

revoke all on function private.record_api_usage(text, text, numeric, boolean, boolean) from public, anon;
grant execute on function private.record_api_usage(text, text, numeric, boolean, boolean) to authenticated;

-- Least privilege. Authenticated users do not receive blanket writes to profile or billing rows.
revoke all on all tables in schema public from anon, public;
grant usage on schema public to authenticated;
grant select on public.users to authenticated;
grant update (display_name) on public.users to authenticated;
grant select, update on public.user_settings to authenticated;
grant select on public.subscriptions to authenticated;

grant select, insert, update, delete on
  public.products,
  public.product_identifiers,
  public.product_variations,
  public.product_snapshots,
  public.amazon_offers,
  public.sellers,
  public.suppliers,
  public.supplier_products,
  public.supplier_verifications,
  public.supplier_product_matches,
  public.fee_estimates,
  public.sales_estimates,
  public.profitability_calculations,
  public.opportunity_scores,
  public.saved_products,
  public.tracked_products,
  public.catalog_uploads,
  public.catalog_scan_jobs,
  public.catalog_scan_results,
  public.research_jobs,
  public.alerts
to authenticated;

grant select on public.api_usage, public.audit_logs to authenticated;
grant usage, select on all sequences in schema public to authenticated;

alter table public.users enable row level security;
alter table public.user_settings enable row level security;
alter table public.products enable row level security;
alter table public.product_identifiers enable row level security;
alter table public.product_variations enable row level security;
alter table public.product_snapshots enable row level security;
alter table public.amazon_offers enable row level security;
alter table public.sellers enable row level security;
alter table public.suppliers enable row level security;
alter table public.supplier_products enable row level security;
alter table public.supplier_verifications enable row level security;
alter table public.supplier_product_matches enable row level security;
alter table public.fee_estimates enable row level security;
alter table public.sales_estimates enable row level security;
alter table public.profitability_calculations enable row level security;
alter table public.opportunity_scores enable row level security;
alter table public.saved_products enable row level security;
alter table public.tracked_products enable row level security;
alter table public.catalog_uploads enable row level security;
alter table public.catalog_scan_jobs enable row level security;
alter table public.catalog_scan_results enable row level security;
alter table public.research_jobs enable row level security;
alter table public.alerts enable row level security;
alter table public.api_usage enable row level security;
alter table public.subscriptions enable row level security;
alter table public.audit_logs enable row level security;

alter table public.users force row level security;
alter table public.user_settings force row level security;
alter table public.products force row level security;
alter table public.product_identifiers force row level security;
alter table public.product_variations force row level security;
alter table public.product_snapshots force row level security;
alter table public.amazon_offers force row level security;
alter table public.sellers force row level security;
alter table public.suppliers force row level security;
alter table public.supplier_products force row level security;
alter table public.supplier_verifications force row level security;
alter table public.supplier_product_matches force row level security;
alter table public.fee_estimates force row level security;
alter table public.sales_estimates force row level security;
alter table public.profitability_calculations force row level security;
alter table public.opportunity_scores force row level security;
alter table public.saved_products force row level security;
alter table public.tracked_products force row level security;
alter table public.catalog_uploads force row level security;
alter table public.catalog_scan_jobs force row level security;
alter table public.catalog_scan_results force row level security;
alter table public.research_jobs force row level security;
alter table public.alerts force row level security;
alter table public.api_usage force row level security;
alter table public.subscriptions force row level security;
alter table public.audit_logs force row level security;

create policy users_select on public.users
  for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));
create policy users_update on public.users
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy user_settings_all on public.user_settings
  for all to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()))
  with check (user_id = (select auth.uid()));

-- Own rows, plus admin read. Inserts and updates cannot be reassigned to another user.
do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'products',
    'product_identifiers',
    'product_variations',
    'product_snapshots',
    'amazon_offers',
    'sellers',
    'suppliers',
    'supplier_products',
    'supplier_verifications',
    'supplier_product_matches',
    'fee_estimates',
    'sales_estimates',
    'profitability_calculations',
    'opportunity_scores',
    'saved_products',
    'tracked_products',
    'catalog_uploads',
    'catalog_scan_jobs',
    'catalog_scan_results',
    'research_jobs',
    'alerts'
  ]
  loop
    execute format(
      'create policy %I on public.%I for select to authenticated using (user_id = (select auth.uid()) or (select private.is_admin()))',
      table_name || '_select',
      table_name
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))',
      table_name || '_insert',
      table_name
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      table_name || '_update',
      table_name
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))',
      table_name || '_delete',
      table_name
    );
  end loop;
end $$;

create policy api_usage_select on public.api_usage
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

create policy audit_logs_select on public.audit_logs
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

create policy subscriptions_select on public.subscriptions
  for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
