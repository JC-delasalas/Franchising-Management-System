-- =============================================================================
-- Baseline schema for FranchiseHub (local dev / fresh environments)
--
-- Replaces the legacy migrations (archived in docs/archive/legacy-migrations/),
-- which could not be replayed: they described tables that only existed in the
-- hosted project and conflicted with each other.
--
-- This schema is derived from what the app code actually reads and writes
-- (src/types/database.ts + src/api/*). Where the code uses two names for the
-- same thing (e.g. orders.location_id vs orders.franchise_location_id), both
-- columns exist and are kept in sync by triggers.
--
-- Security model (CLAUDE.md constitutional rules):
--   * RLS is enabled on every table that touches franchisee data (rule 6).
--   * "Head office" = user_profiles.role in ('franchisor','admin').
--   * Franchisees only see rows for branches they own/manage, or their own rows.
--   * Only head office may write brand-critical data such as products/prices (rule 1).
--   * No DELETE policy on sales records, orders or invoices: they are never
--     deleted through the API (rule 4). Corrections go through status changes.
-- =============================================================================

create extension if not exists "uuid-ossp" with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- Generic helpers
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Keeps location_id and franchise_location_id identical on tables where the
-- app writes/filters by either name.
create or replace function public.sync_location_columns()
returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' and new.location_id is distinct from old.location_id
     and new.franchise_location_id is not distinct from old.franchise_location_id then
    new.franchise_location_id := new.location_id;
  else
    new.location_id := coalesce(new.franchise_location_id, new.location_id);
    new.franchise_location_id := coalesce(new.franchise_location_id, new.location_id);
  end if;
  return new;
end $$;

-- -----------------------------------------------------------------------------
-- Organizations & users
-- -----------------------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  logo_url text,
  website text,
  contact_email text,
  contact_phone text,
  address jsonb not null default '{}',
  type text not null default 'franchisor' check (type in ('franchisor','management_company','investor')),
  status text not null default 'active' check (status in ('active','inactive','suspended')),
  settings jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique,
  full_name text,
  phone text,
  avatar_url text,
  role text not null default 'franchisee' check (role in ('user','franchisee','franchisor','admin','staff')),
  status text not null default 'active' check (status in ('active','inactive','suspended')),
  organization_id uuid references public.organizations(id),
  -- metadata.primary_location_id is how franchisee dashboards find their branch
  metadata jsonb not null default '{}',
  timezone text not null default 'Asia/Manila',
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.user_profiles(role, status);

create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  role text not null default 'member',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

-- Role lookups used by RLS. SECURITY DEFINER so policies on user_profiles
-- don't recurse into themselves.
create or replace function public.current_user_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.user_profiles where id = auth.uid()
$$;

create or replace function public.is_head_office()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role in ('franchisor','admin') from public.user_profiles where id = auth.uid()), false)
$$;

-- Create a profile automatically for every new auth user.
-- Self-signups always start as 'franchisee': role elevation is a head-office action.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.user_profiles (id, email, full_name, role)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
          'franchisee')
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Users may edit their own profile, but never their own role/status/org.
-- The client upserts the profile on every login and sends a role, so this
-- trigger is what stops a franchisee from promoting themselves.
create or replace function public.protect_profile_privileges()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_head_office() then
    return new;  -- service role / SQL / head office
  end if;
  if tg_op = 'INSERT' then
    new.role := 'franchisee';
    new.status := 'active';
    new.organization_id := null;
  else
    new.role := old.role;
    new.status := old.status;
    new.organization_id := old.organization_id;
  end if;
  return new;
end $$;

create trigger protect_profile_privileges
  before insert or update on public.user_profiles
  for each row execute function public.protect_profile_privileges();

-- -----------------------------------------------------------------------------
-- Franchise brands, packages, applications
-- -----------------------------------------------------------------------------
create table public.franchises (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id),
  name text not null,
  brand text,
  brand_name text,
  slug text unique,
  description text,
  category text,
  investment_range_min numeric(14,2),
  investment_range_max numeric(14,2),
  franchise_fee numeric(14,2),
  royalty_rate numeric(5,2),
  marketing_fee_rate numeric(5,2),
  territory text,
  support_provided text[] not null default '{}',
  requirements text[] not null default '{}',
  contact_email text,
  contact_phone text,
  website_url text,
  logo_url text,
  images text[] not null default '{}',
  status text not null default 'active' check (status in ('active','inactive','pending','suspended')),
  featured boolean not null default false,
  owner_id uuid references public.user_profiles(id),
  franchisor_id uuid generated always as (owner_id) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.franchise_packages (
  id uuid primary key default gen_random_uuid(),
  franchise_id uuid not null references public.franchises(id) on delete cascade,
  name text not null,
  package_type text,
  description text,
  initial_fee numeric(14,2) not null default 0,
  monthly_royalty_rate numeric(5,2) not null default 0,
  marketing_fee_rate numeric(5,2) not null default 0,
  included_products text[] not null default '{}',
  max_locations integer not null default 1,
  territory_size text,
  support_level text not null default 'standard',
  training_hours integer not null default 0,
  equipment_included boolean not null default false,
  marketing_materials_included boolean not null default false,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create sequence public.application_number_seq;

create table public.franchise_applications (
  id uuid primary key default gen_random_uuid(),
  application_number text unique default ('APP-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.application_number_seq')::text, 5, '0')),
  franchise_id uuid references public.franchises(id),
  package_id uuid references public.franchise_packages(id),
  applicant_id uuid not null references public.user_profiles(id) on delete cascade,
  applicant_name text,
  status text not null default 'pending' check (status in ('draft','pending','under_review','approved','rejected','withdrawn')),
  overall_status text not null default 'pending',
  application_data jsonb not null default '{}',
  initial_payment_amount numeric(14,2),
  monthly_royalty_amount numeric(14,2),
  business_plan text,
  financial_statements jsonb not null default '{}',
  "references" jsonb not null default '{}',
  -- reviewer columns are plain uuids (no FK) so that embedding
  -- user_profiles via applicant_id stays unambiguous for PostgREST
  reviewed_by uuid,
  approved_by uuid,
  approved_at timestamptz,
  rejection_reason text,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  workflow_started_at timestamptz,
  workflow_completed_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Multi-tier application review. Decisions are recorded for admin review;
-- nothing here auto-approves or auto-terminates anything (rule 2).
create table public.approval_workflow (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.franchise_applications(id) on delete cascade,
  tier_level integer not null default 1,
  tier_name text,
  status text not null default 'pending' check (status in ('pending','approved','conditional','rejected','skipped')),
  assigned_to uuid,
  approved_by uuid,
  approved_at timestamptz,
  comments text,
  due_date timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.approval_conditions (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.franchise_applications(id) on delete cascade,
  workflow_id uuid references public.approval_workflow(id) on delete cascade,
  condition_type text,
  description text not null,
  due_date timestamptz,
  status text not null default 'pending',
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.approval_history (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.franchise_applications(id) on delete cascade,
  tier_level integer,
  action text not null,
  performed_by uuid,
  comments text,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Branches (franchise locations)
-- -----------------------------------------------------------------------------
create table public.franchise_locations (
  id uuid primary key default gen_random_uuid(),
  franchise_id uuid references public.franchises(id),
  franchisee_id uuid references public.user_profiles(id),
  manager_id uuid references public.user_profiles(id),
  name text not null,
  location_code text unique,
  address text,
  city text,
  state text,
  postal_code text,
  country text not null default 'Philippines',
  latitude numeric(10,8),
  longitude numeric(11,8),
  phone text,
  phone_number text,
  email text,
  status text not null default 'open' check (status in ('planning','construction','training','open','active','closed','sold')),
  opening_date date,
  closing_date date,
  operating_hours jsonb not null default '{}',
  square_footage integer,
  seating_capacity integer,
  parking_spaces integer,
  monthly_revenue numeric(14,2) not null default 0,
  currency text not null default 'PHP',
  shipping_zone text,
  staff_members jsonb not null default '[]',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.franchise_locations(franchisee_id);
create index on public.franchise_locations(franchise_id);

-- Branches the current user may see: ones they own or manage.
create or replace function public.my_location_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select id from public.franchise_locations
  where franchisee_id = auth.uid() or manager_id = auth.uid()
$$;

create or replace function public.can_access_location(p_location_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_head_office()
      or exists (select 1 from public.franchise_locations
                 where id = p_location_id
                   and (franchisee_id = auth.uid() or manager_id = auth.uid()))
$$;

-- -----------------------------------------------------------------------------
-- Catalog
-- -----------------------------------------------------------------------------
create table public.product_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  parent_id uuid references public.product_categories(id),
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Prices, recipes and supplier info are brand-critical: head office only (rule 1).
create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  sku text not null unique,
  category_id uuid references public.product_categories(id),
  category text,
  subcategory text,
  brand text,
  price numeric(12,2) not null default 0,
  cost numeric(12,2),
  cost_price numeric(12,2) generated always as (cost) stored,
  unit_of_measure text not null default 'pcs',
  weight numeric(10,3),
  dimensions jsonb not null default '{}',
  images text[] not null default '{}',
  tags text[] not null default '{}',
  active boolean not null default true,
  featured boolean not null default false,
  minimum_order_quantity integer not null default 1,
  maximum_order_quantity integer,
  minimum_order_qty integer generated always as (minimum_order_quantity) stored,
  maximum_order_qty integer generated always as (maximum_order_quantity) stored,
  reorder_level integer not null default 10,
  supplier_info jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.products(category);
create index on public.products(active);

-- -----------------------------------------------------------------------------
-- Inventory
-- -----------------------------------------------------------------------------
create table public.warehouses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text unique,
  address text,
  city text,
  state text,
  postal_code text,
  country text not null default 'Philippines',
  manager_id uuid references public.user_profiles(id),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Head-office warehouse stock
create table public.inventory_levels (
  id uuid primary key default gen_random_uuid(),
  warehouse_id uuid not null references public.warehouses(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  quantity_on_hand integer not null default 0,
  reserved_quantity integer not null default 0,
  available_quantity integer generated always as (quantity_on_hand - reserved_quantity) stored,
  current_stock integer generated always as (quantity_on_hand) stored,
  reorder_level integer not null default 10,
  max_stock_level integer,
  cost_per_unit numeric(12,2),
  expiry_date date,
  last_counted_at timestamptz,
  last_restocked_at timestamptz,
  last_updated timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (warehouse_id, product_id)
);

-- Branch-level stock
create table public.inventory (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.franchise_locations(id) on delete cascade,
  warehouse_id uuid references public.warehouses(id),
  product_id uuid not null references public.products(id) on delete cascade,
  current_stock integer not null default 0,
  reserved_stock integer not null default 0,
  quantity_on_hand integer generated always as (current_stock) stored,
  reserved_quantity integer generated always as (reserved_stock) stored,
  available_quantity integer generated always as (current_stock - reserved_stock) stored,
  reorder_level integer not null default 10,
  max_stock integer,
  max_stock_level integer generated always as (max_stock) stored,
  unit_cost numeric(12,2),
  last_restocked_at timestamptz,
  last_counted_at timestamptz,
  last_updated timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (location_id, product_id)
);

create table public.inventory_transactions (
  id uuid primary key default gen_random_uuid(),
  franchise_location_id uuid references public.franchise_locations(id) on delete cascade,
  location_id uuid references public.franchise_locations(id) on delete cascade,
  product_id uuid references public.products(id),
  transaction_type text not null,
  quantity_change integer not null,
  reference_type text,
  reference_id uuid,
  notes text,
  created_by uuid,
  created_at timestamptz not null default now()
);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  warehouse_id uuid references public.warehouses(id),
  product_id uuid references public.products(id),
  movement_type text not null check (movement_type in ('in','out','adjustment','transfer','return')),
  quantity integer not null,
  unit_cost numeric(12,2),
  reference_type text,
  reference_id uuid,
  notes text,
  performed_by uuid,
  movement_date timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.inventory_reservations (
  id uuid primary key default gen_random_uuid(),
  location_id uuid references public.franchise_locations(id) on delete cascade,
  product_id uuid references public.products(id),
  order_id uuid,
  quantity integer not null,
  status text not null default 'active',
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Per-user commerce data
-- -----------------------------------------------------------------------------
create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  type text not null check (type in ('bank_transfer','credit_card','debit_card','gcash','cash_on_delivery')),
  provider text not null,
  provider_payment_method_id text not null,
  is_default boolean not null default false,
  is_active boolean not null default true,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  address_type text not null default 'both' check (address_type in ('billing','shipping','both')),
  recipient_name text not null,
  company_name text,
  address_line_1 text not null,
  address_line_2 text,
  city text not null,
  state_province text not null,
  postal_code text not null,
  country text not null default 'Philippines',
  phone_number text,
  delivery_instructions text,
  nickname text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.shopping_cart (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  quantity integer not null default 1 check (quantity > 0),
  added_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, product_id)
);

create table public.reorder_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.user_profiles(id) on delete cascade,
  name text not null,
  description text,
  template_data jsonb not null default '[]',
  is_favorite boolean not null default false,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Orders (branch -> head office supply orders)
-- -----------------------------------------------------------------------------
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  franchise_location_id uuid references public.franchise_locations(id),
  location_id uuid,
  created_by uuid references public.user_profiles(id),
  status text not null default 'draft' check (status in ('draft','pending_approval','approved','rejected','processing','shipped','delivered','cancelled')),
  order_type text not null default 'inventory' check (order_type in ('inventory','equipment','marketing','maintenance')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  subtotal numeric(14,2) not null default 0,
  tax_amount numeric(14,2) not null default 0,
  shipping_amount numeric(14,2) not null default 0,
  discount_amount numeric(14,2) not null default 0,
  total_amount numeric(14,2) not null default 0,
  payment_method_id uuid references public.payment_methods(id),
  billing_address_id uuid,
  shipping_address_id uuid,
  shipping_info jsonb not null default '{}',
  carrier text,
  tracking_number text,
  shipping_method text,
  estimated_delivery_date date,
  shipped_date timestamptz,
  delivered_date timestamptz,
  -- approver is a plain uuid so `user_profiles(...)` embeds resolve to created_by
  approved_by uuid,
  approved_at timestamptz,
  approval_comments text,
  rejection_reason text,
  notes text,
  order_notes text,
  internal_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orders_billing_address_id_fkey foreign key (billing_address_id) references public.addresses(id),
  constraint orders_shipping_address_id_fkey foreign key (shipping_address_id) references public.addresses(id)
);
create index on public.orders(franchise_location_id, created_at desc);
create index on public.orders(status);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id),
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,2) not null,
  line_total numeric(14,2) generated always as (quantity * unit_price) stored,
  total_price numeric(14,2) generated always as (quantity * unit_price) stored,
  delivered_quantity integer not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  previous_status text,
  new_status text not null,
  changed_by uuid,
  notes text,
  created_at timestamptz not null default now()
);

create table public.order_approvals (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  approver_id uuid references public.user_profiles(id),
  approval_level integer not null default 1,
  action text not null,
  comments text,
  created_at timestamptz not null default now()
);

create table public.shipments (
  id uuid primary key default gen_random_uuid(),
  shipment_number text unique,
  order_id uuid not null references public.orders(id) on delete cascade,
  carrier text,
  tracking_number text,
  status text not null default 'preparing',
  shipping_address jsonb not null default '{}',
  estimated_delivery timestamptz,
  actual_delivery timestamptz,
  delivery_proof jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Billing. These are internal billing statements between head office and a
-- branch, NOT BIR official receipts / sales invoices (rule 4).
-- -----------------------------------------------------------------------------
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null unique,
  order_id uuid references public.orders(id),
  location_id uuid references public.franchise_locations(id),
  customer_id uuid,
  invoice_type text not null default 'order',
  invoice_date timestamptz not null default now(),
  due_date timestamptz,
  status text not null default 'draft' check (status in ('draft','sent','paid','overdue','cancelled')),
  subtotal numeric(14,2) not null default 0,
  tax_amount numeric(14,2) not null default 0,
  shipping_amount numeric(14,2) not null default 0,
  discount_amount numeric(14,2) not null default 0,
  total_amount numeric(14,2) not null default 0,
  currency text not null default 'PHP',
  payment_terms text default 'Net 30',
  notes text,
  line_items jsonb not null default '[]',
  billing_address jsonb not null default '{}',
  shipping_address jsonb not null default '{}',
  payment_info jsonb,
  paid_date timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.invoice_line_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  product_id uuid references public.products(id),
  description text,
  quantity integer not null default 1,
  unit_price numeric(12,2) not null default 0,
  line_total numeric(14,2) generated always as (quantity * unit_price) stored,
  created_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid references public.invoices(id),
  amount numeric(14,2) not null,
  payment_date timestamptz not null default now(),
  payment_method text,
  payment_reference text,
  status text not null default 'pending' check (status in ('pending','processing','completed','failed','cancelled','refunded')),
  processed_by uuid,
  created_at timestamptz not null default now()
);

create table public.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  franchise_id uuid references public.franchises(id),
  franchise_location_id uuid references public.franchise_locations(id),
  transaction_type text not null,
  amount numeric(14,2) not null,
  currency text not null default 'PHP',
  status text not null default 'pending',
  gateway_transaction_id text,
  description text,
  metadata jsonb not null default '{}',
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

create sequence public.transaction_number_seq;

-- Append-only audit trail of order/payment status changes.
create table public.transaction_history (
  id uuid primary key default gen_random_uuid(),
  transaction_number text unique default ('TXN-' || lpad(nextval('public.transaction_number_seq')::text, 8, '0')),
  transaction_type text not null,
  reference_type text,
  reference_id uuid,
  amount numeric(14,2),
  status text,
  previous_status text,
  new_status text,
  description text,
  notes text,
  metadata jsonb not null default '{}',
  changed_by uuid,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Sales reported by branches. Never deleted via the API (rule 4).
-- -----------------------------------------------------------------------------
create table public.sales_records (
  id uuid primary key default gen_random_uuid(),
  franchise_location_id uuid references public.franchise_locations(id),
  location_id uuid,
  sale_date date not null default current_date,
  total_amount numeric(14,2) not null default 0,
  items_sold integer not null default 0,
  customer_count integer not null default 0,
  payment_method text,
  notes text,
  -- Manually entered sales need head-office review (CLAUDE.md rule 7)
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.sales_records(franchise_location_id, sale_date desc);

-- -----------------------------------------------------------------------------
-- Notifications
-- -----------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid references public.user_profiles(id) on delete cascade,
  user_id uuid references public.user_profiles(id) on delete cascade,
  sender_id uuid default auth.uid(),
  type text not null default 'system_announcement',
  category text,
  title text not null,
  message text not null,
  data jsonb not null default '{}',
  metadata jsonb not null default '{}',
  related_order_id uuid references public.orders(id) on delete set null,
  action_url text,
  priority text not null default 'medium' check (priority in ('low','medium','normal','high','urgent')),
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.notifications(recipient_id, created_at desc);

-- The app writes both user_id and recipient_id, and marks read via either
-- read_at or is_read; keep each pair consistent.
create or replace function public.sync_notification_columns()
returns trigger language plpgsql as $$
begin
  new.recipient_id := coalesce(new.recipient_id, new.user_id);
  new.user_id := coalesce(new.user_id, new.recipient_id);
  if new.read_at is not null then new.is_read := true; end if;
  if new.is_read and new.read_at is null then new.read_at := now(); end if;
  return new;
end $$;

create table public.user_notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.user_profiles(id) on delete cascade,
  email_notifications boolean not null default true,
  push_notifications boolean not null default true,
  order_updates boolean not null default true,
  system_announcements boolean not null default true,
  marketing_notifications boolean not null default false,
  low_stock_alerts boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Suppliers (head office only; franchisees never see supplier details)
-- -----------------------------------------------------------------------------
create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id),
  name text not null,
  code text unique,
  supplier_type text,
  status text not null default 'active',
  contact_name text,
  contact_email text,
  contact_phone text,
  address text,
  payment_terms text,
  lead_time_days integer not null default 7,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.supplier_products (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  supplier_sku text,
  unit_cost numeric(12,2),
  minimum_order_quantity integer not null default 1,
  lead_time_days integer,
  priority_rank integer not null default 1,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (supplier_id, product_id)
);

create table public.supplier_contracts (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  contract_number text,
  start_date date,
  end_date date,
  status text not null default 'active',
  terms text,
  created_at timestamptz not null default now()
);

create table public.supplier_performance (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  period_start date,
  period_end date,
  overall_rating numeric(3,2),
  on_time_delivery_rate numeric(5,2),
  quality_rating numeric(3,2),
  created_at timestamptz not null default now()
);

create table public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  po_number text not null unique,
  organization_id uuid references public.organizations(id),
  supplier_id uuid references public.suppliers(id),
  franchise_location_id uuid references public.franchise_locations(id),
  order_id uuid references public.orders(id),
  status text not null default 'draft',
  total_amount numeric(14,2) not null default 0,
  order_date date not null default current_date,
  expected_delivery_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Files (marketing assets etc.)
-- -----------------------------------------------------------------------------
create table public.file_storage (
  id uuid primary key default gen_random_uuid(),
  filename text not null,
  original_filename text,
  file_path text not null,
  file_size bigint,
  mime_type text,
  category text,
  description text,
  version integer not null default 1,
  is_active boolean not null default true,
  is_public boolean not null default false,
  uploaded_by uuid,
  franchise_id uuid references public.franchises(id),
  location_id uuid references public.franchise_locations(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Triggers
-- -----------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'organizations','user_profiles','franchises','franchise_packages','franchise_applications',
    'approval_workflow','approval_conditions','franchise_locations','product_categories','products',
    'warehouses','inventory_levels','inventory','payment_methods','addresses','shopping_cart',
    'reorder_templates','orders','order_items','shipments','invoices','sales_records','notifications',
    'user_notification_preferences','suppliers','supplier_products','purchase_orders','file_storage']
  loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
  foreach t in array array['orders','sales_records','inventory_transactions'] loop
    execute format('create trigger sync_location_columns before insert or update on public.%I for each row execute function public.sync_location_columns()', t);
  end loop;
end $$;

create trigger sync_notification_columns before insert or update on public.notifications
  for each row execute function public.sync_notification_columns();

-- Log every order status change to the audit tables.
create or replace function public.log_order_status_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    insert into public.transaction_history (transaction_type, reference_type, reference_id, amount, previous_status, new_status, description, changed_by)
    values ('order_status_change', 'order', new.id, new.total_amount, old.status, new.status,
            'Order ' || new.order_number || ': ' || old.status || ' -> ' || new.status, auth.uid());
  end if;
  return new;
end $$;

create trigger log_order_status_change after update on public.orders
  for each row execute function public.log_order_status_change();

-- -----------------------------------------------------------------------------
-- Views (security_invoker so the caller's RLS applies)
-- -----------------------------------------------------------------------------
create view public.unified_inventory with (security_invoker = true) as
select il.id, 'warehouse'::text as inventory_type, il.warehouse_id as location_id, w.name as location_name,
       w.city, 'warehouse'::text as location_type, il.product_id, p.name as product_name, p.sku, p.category,
       il.quantity_on_hand as quantity, il.reserved_quantity, il.available_quantity,
       il.reorder_level as reorder_point, il.max_stock_level,
       coalesce(il.cost_per_unit, p.cost, 0) as unit_cost,
       il.quantity_on_hand * coalesce(il.cost_per_unit, p.cost, 0) as total_value,
       il.last_counted_at, il.last_restocked_at, il.created_at, il.updated_at
from public.inventory_levels il
join public.warehouses w on w.id = il.warehouse_id
join public.products p on p.id = il.product_id
union all
select i.id, 'location', i.location_id, fl.name, fl.city, 'franchise_location', i.product_id, p.name, p.sku, p.category,
       i.current_stock, i.reserved_stock, i.available_quantity, i.reorder_level, i.max_stock,
       coalesce(i.unit_cost, p.cost, 0), i.current_stock * coalesce(i.unit_cost, p.cost, 0),
       i.last_counted_at, i.last_restocked_at, i.created_at, i.updated_at
from public.inventory i
join public.franchise_locations fl on fl.id = i.location_id
join public.products p on p.id = i.product_id;

create view public.inventory_summary with (security_invoker = true) as
select inventory_type, location_id, location_name, location_type,
       count(distinct product_id) as total_products,
       sum(quantity) as total_quantity,
       sum(total_value) as total_value,
       count(*) filter (where quantity <= reorder_point) as low_stock_items,
       round(avg(quantity), 2) as avg_quantity_per_product,
       max(updated_at) as last_updated
from public.unified_inventory
group by inventory_type, location_id, location_name, location_type;

create view public.inventory_status with (security_invoker = true) as
select il.warehouse_id, w.name as warehouse_name, il.product_id, p.name as product_name, p.sku, p.category,
       il.quantity_on_hand, il.available_quantity, il.reorder_level,
       case when il.quantity_on_hand = 0 then 'out_of_stock'
            when il.quantity_on_hand <= il.reorder_level then 'low_stock'
            else 'in_stock' end as stock_status,
       case when il.quantity_on_hand = 0 then 'critical'
            when il.quantity_on_hand <= il.reorder_level then 'warning'
            else 'normal' end as alert_level
from public.inventory_levels il
join public.warehouses w on w.id = il.warehouse_id
join public.products p on p.id = il.product_id;

-- Older hooks read branch stock under this name; same rows as public.inventory.
create view public.inventory_items with (security_invoker = true) as
select * from public.inventory;

create view public.low_stock_alerts with (security_invoker = true) as
select u.product_id, u.location_id as warehouse_id, u.location_id, u.inventory_type,
       u.quantity as current_stock, u.reorder_point as reorder_level,
       greatest(coalesce(u.max_stock_level, u.reorder_point * 3) - u.quantity, 0) as suggested_reorder_quantity,
       u.product_name, u.sku as product_sku, u.location_name as warehouse_name,
       case when u.quantity = 0 then 0 else greatest(1, u.quantity / greatest(u.reorder_point / 7, 1)) end as days_until_stockout,
       case when u.quantity = 0 then 'critical'
            when u.quantity <= u.reorder_point / 2 then 'high'
            else 'medium' end as priority
from public.unified_inventory u
where u.quantity <= u.reorder_point;

create view public.order_summary with (security_invoker = true) as
select o.id, o.order_number, fl.name as location_name, f.name as franchise_name, org.name as organization_name,
       o.status, o.total_amount, o.created_at::date as order_date, o.created_at,
       (select count(*) from public.order_items oi where oi.order_id = o.id) as item_count
from public.orders o
left join public.franchise_locations fl on fl.id = o.franchise_location_id
left join public.franchises f on f.id = fl.franchise_id
left join public.organizations org on org.id = f.organization_id;

create view public.financial_summary with (security_invoker = true) as
select fl.id as location_id, fl.name as location_name, f.name as franchise_name,
       (select count(*) from public.orders o where o.franchise_location_id = fl.id and o.created_at > now() - interval '30 days') as orders_last_30_days,
       (select coalesce(sum(total_amount),0) from public.orders o where o.franchise_location_id = fl.id and o.created_at > now() - interval '30 days') as order_total_last_30_days,
       (select count(*) from public.sales_records s where s.franchise_location_id = fl.id and s.sale_date > current_date - 30) as sales_count_last_30_days,
       (select coalesce(sum(total_amount),0) from public.sales_records s where s.franchise_location_id = fl.id and s.sale_date > current_date - 30) as sales_total_last_30_days,
       (select count(*) from public.invoices i where i.location_id = fl.id and i.status in ('draft','sent','overdue')) as pending_invoices,
       (select coalesce(sum(total_amount),0) from public.invoices i where i.location_id = fl.id and i.status in ('draft','sent','overdue')) as pending_invoice_amount
from public.franchise_locations fl
left join public.franchises f on f.id = fl.franchise_id;

create view public.approval_workflow_dashboard with (security_invoker = true) as
select aw.*, fa.application_number, fa.status as application_status, fa.overall_status,
       fa.submitted_at, f.name as franchise_name, up.full_name as applicant_name, up.email as applicant_email
from public.approval_workflow aw
join public.franchise_applications fa on fa.id = aw.application_id
left join public.franchises f on f.id = fa.franchise_id
left join public.user_profiles up on up.id = fa.applicant_id;

-- -----------------------------------------------------------------------------
-- RPC functions
-- -----------------------------------------------------------------------------
create sequence public.order_number_seq;
create sequence public.invoice_number_seq;
create sequence public.shipment_number_seq;

create or replace function public.generate_order_number() returns text language sql as $$
  select 'ORD-' || to_char(now(), 'YYYYMMDD') || '-' || lpad(nextval('public.order_number_seq')::text, 5, '0')
$$;
create or replace function public.generate_invoice_number() returns text language sql as $$
  -- Internal billing numbers deliberately avoid BIR-style serials (see CLAUDE.md)
  select 'BILL-' || to_char(now(), 'YYYYMM') || '-' || lpad(nextval('public.invoice_number_seq')::text, 5, '0')
$$;
create or replace function public.generate_shipment_number() returns text language sql as $$
  select 'SHP-' || to_char(now(), 'YYYYMMDD') || '-' || lpad(nextval('public.shipment_number_seq')::text, 5, '0')
$$;

-- KPI functions run as the caller (security invoker), so RLS limits what they see.
create or replace function public.calculate_franchisee_kpis(p_location_id uuid)
returns json language sql stable as $$
  with s as (
    select
      coalesce(sum(total_amount) filter (where sale_date = current_date), 0) as today,
      coalesce(sum(total_amount) filter (where sale_date > current_date - 7), 0) as week,
      coalesce(sum(total_amount) filter (where sale_date > current_date - 30), 0) as month,
      coalesce(sum(total_amount) filter (where sale_date <= current_date - 30 and sale_date > current_date - 60), 0) as prev_month
    from public.sales_records where franchise_location_id = p_location_id
  ), o as (
    select count(*) as cnt, coalesce(avg(total_amount), 0) as avg_value
    from public.orders where franchise_location_id = p_location_id and created_at > now() - interval '30 days'
  ), i as (
    select coalesce(sum(current_stock * coalesce(unit_cost, 0)), 0) as value,
           count(*) filter (where current_stock <= reorder_level) as low
    from public.inventory where location_id = p_location_id
  )
  select json_build_object(
    'todaySales', s.today, 'weekSales', s.week, 'monthSales', s.month,
    'salesChange', case when s.prev_month > 0 then round((s.month - s.prev_month) / s.prev_month * 100, 1) else 0 end,
    'orderCount', o.cnt, 'avgOrderValue', round(o.avg_value, 2),
    'inventoryValue', i.value, 'lowStockItems', i.low)
  from s, o, i
$$;

create or replace function public.calculate_franchisor_kpis(p_franchisor_id uuid)
returns json language sql stable as $$
  with locs as (
    select fl.id from public.franchise_locations fl
    join public.franchises f on f.id = fl.franchise_id
    where f.owner_id = p_franchisor_id
  ), cur as (
    select coalesce(sum(total_amount), 0) as revenue from public.sales_records
    where franchise_location_id in (select id from locs) and sale_date > current_date - 30
  ), prev as (
    select coalesce(sum(total_amount), 0) as revenue from public.sales_records
    where franchise_location_id in (select id from locs) and sale_date <= current_date - 30 and sale_date > current_date - 60
  ), oc as (
    select count(*) filter (where created_at > now() - interval '30 days') as cur,
           count(*) filter (where created_at <= now() - interval '30 days' and created_at > now() - interval '60 days') as prev,
           coalesce(avg(total_amount) filter (where created_at > now() - interval '30 days'), 0) as avg_value
    from public.orders where franchise_location_id in (select id from locs) and status <> 'cancelled'
  )
  select json_build_object(
    'totalRevenue', cur.revenue,
    'totalOrders', oc.cur,
    'activeLocations', (select count(*) from public.franchise_locations where id in (select id from locs) and status in ('open','active')),
    'averageOrderValue', round(oc.avg_value, 2),
    'revenueGrowth', case when prev.revenue > 0 then round((cur.revenue - prev.revenue) / prev.revenue * 100, 1) else 0 end,
    'orderGrowth', case when oc.prev > 0 then round((oc.cur - oc.prev)::numeric / oc.prev * 100, 1) else 0 end)
  from cur, prev, oc
$$;

create or replace function public.get_network_inventory_summary()
returns table (total_locations bigint, total_products bigint, total_inventory_value numeric,
               warehouse_value numeric, location_value numeric, critical_stock_items bigint, low_stock_items bigint)
language sql stable as $$
  select count(distinct location_id), count(distinct product_id), coalesce(sum(total_value), 0),
         coalesce(sum(total_value) filter (where inventory_type = 'warehouse'), 0),
         coalesce(sum(total_value) filter (where inventory_type = 'location'), 0),
         count(*) filter (where quantity = 0),
         count(*) filter (where quantity > 0 and quantity <= reorder_point)
  from public.unified_inventory
$$;

-- Warehouse stock adjustment; head office only, always logged as a stock movement.
create or replace function public.update_inventory_level(p_warehouse_id uuid, p_product_id uuid,
                                                         p_quantity_change integer, p_movement_type text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_head_office() then
    raise exception 'Only head office can adjust warehouse stock';
  end if;
  insert into public.inventory_levels (warehouse_id, product_id, quantity_on_hand)
  values (p_warehouse_id, p_product_id, greatest(p_quantity_change, 0))
  on conflict (warehouse_id, product_id)
  do update set quantity_on_hand = greatest(public.inventory_levels.quantity_on_hand + p_quantity_change, 0),
                last_updated = now();
  insert into public.stock_movements (warehouse_id, product_id, movement_type, quantity, performed_by)
  values (p_warehouse_id, p_product_id, p_movement_type, p_quantity_change, auth.uid());
end $$;

-- Head office approves/rejects a branch order. Records the decision; it does
-- not charge, penalize or finalize anything financially (rule 2).
create or replace function public.process_order_approval(p_order_id uuid, p_approver_id uuid,
                                                         p_action text, p_comments text default null)
returns json language plpgsql security definer set search_path = public as $$
declare v_status text;
begin
  if not public.is_head_office() then
    raise exception 'Only head office can approve orders';
  end if;
  v_status := case p_action when 'approve' then 'approved' when 'approved' then 'approved' else 'rejected' end;
  update public.orders
     set status = v_status,
         approved_by = case when v_status = 'approved' then p_approver_id end,
         approved_at = case when v_status = 'approved' then now() end,
         approval_comments = p_comments,
         rejection_reason = case when v_status = 'rejected' then p_comments end
   where id = p_order_id and status = 'pending_approval';
  if not found then
    raise exception 'Order % is not pending approval', p_order_id;
  end if;
  insert into public.order_approvals (order_id, approver_id, action, comments)
  values (p_order_id, p_approver_id, v_status, p_comments);
  return json_build_object('success', true, 'order_id', p_order_id, 'status', v_status);
end $$;

create or replace function public.advance_approval_workflow(p_application_id uuid, p_current_tier integer,
                                                            p_approved_by uuid, p_approval_type text, p_comments text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_head_office() then raise exception 'Only head office can review applications'; end if;
  update public.approval_workflow
     set status = case when p_approval_type = 'conditional' then 'conditional' else 'approved' end,
         approved_by = p_approved_by, approved_at = now(), comments = p_comments
   where application_id = p_application_id and tier_level = p_current_tier;
  insert into public.approval_history (application_id, tier_level, action, performed_by, comments)
  values (p_application_id, p_current_tier, p_approval_type, p_approved_by, p_comments);
  -- Final approval of the application stays a deliberate admin action once all tiers pass.
  if not exists (select 1 from public.approval_workflow
                 where application_id = p_application_id and status = 'pending') then
    update public.franchise_applications
       set overall_status = 'ready_for_final_review', workflow_completed_at = now()
     where id = p_application_id;
  end if;
end $$;

create or replace function public.reject_application(p_application_id uuid, p_tier_level integer,
                                                     p_rejected_by uuid, p_rejection_reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_head_office() then raise exception 'Only head office can review applications'; end if;
  update public.approval_workflow set status = 'rejected', approved_by = p_rejected_by,
         approved_at = now(), comments = p_rejection_reason
   where application_id = p_application_id and tier_level = p_tier_level;
  update public.franchise_applications
     set status = 'rejected', overall_status = 'rejected', rejection_reason = p_rejection_reason,
         reviewed_by = p_rejected_by, reviewed_at = now()
   where id = p_application_id;
  insert into public.approval_history (application_id, tier_level, action, performed_by, comments)
  values (p_application_id, p_tier_level, 'rejected', p_rejected_by, p_rejection_reason);
end $$;

create or replace function public.get_user_accessible_locations(user_id uuid)
returns table (id uuid, name text) language sql stable security definer set search_path = public as $$
  -- Callers may only ask about themselves unless they are head office
  select fl.id, fl.name from public.franchise_locations fl
  where (get_user_accessible_locations.user_id = auth.uid() or public.is_head_office())
    and (exists (select 1 from public.user_profiles up
                 where up.id = get_user_accessible_locations.user_id and up.role in ('franchisor','admin'))
         or fl.franchisee_id = get_user_accessible_locations.user_id
         or fl.manager_id = get_user_accessible_locations.user_id)
$$;

-- Audit trail for edits to sales reports, billing statements and payments (rule 4).
create or replace function public.audit_financial_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.transaction_history (transaction_type, reference_type, reference_id, amount,
                                          previous_status, new_status, description, metadata, changed_by)
  values (tg_table_name || '_' || lower(tg_op), tg_table_name, new.id,
          case when tg_table_name in ('sales_records','invoices','payments') then (to_jsonb(new)->>(case when tg_table_name='payments' then 'amount' else 'total_amount' end))::numeric end,
          case when tg_op = 'UPDATE' then to_jsonb(old)->>'status' end, to_jsonb(new)->>'status',
          tg_op || ' on ' || tg_table_name,
          case when tg_op = 'UPDATE' then jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new))
               else jsonb_build_object('new', to_jsonb(new)) end,
          auth.uid());
  return new;
end $$;

-- Branches can only submit sales as 'pending'; approval is a head-office action.
create or replace function public.force_pending_sales_review()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_head_office() then
    new.status := 'pending';
    new.reviewed_by := null;
    new.reviewed_at := null;
  end if;
  return new;
end $$;

create trigger force_pending_sales_review before insert on public.sales_records
  for each row execute function public.force_pending_sales_review();

create trigger audit_sales_records after insert or update on public.sales_records
  for each row execute function public.audit_financial_change();
create trigger audit_invoices after insert or update on public.invoices
  for each row execute function public.audit_financial_change();
create trigger audit_payments after insert or update on public.payments
  for each row execute function public.audit_financial_change();

-- -----------------------------------------------------------------------------
-- Function privileges (CLAUDE.md: SECURITY DEFINER must not be callable by
-- default). Trigger functions: nobody calls them directly.
-- -----------------------------------------------------------------------------
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.protect_profile_privileges() from public, anon, authenticated;
revoke execute on function public.log_order_status_change() from public, anon, authenticated;
revoke execute on function public.audit_financial_change() from public, anon, authenticated;
revoke execute on function public.force_pending_sales_review() from public, anon, authenticated;
-- RPCs for signed-in users only; each checks head-office role internally.
do $$
declare f text;
begin
  foreach f in array array[
    'public.current_user_role()', 'public.my_location_ids()', 'public.can_access_location(uuid)',
    'public.update_inventory_level(uuid,uuid,integer,text)', 'public.process_order_approval(uuid,uuid,text,text)',
    'public.advance_approval_workflow(uuid,integer,uuid,text,text)', 'public.reject_application(uuid,integer,uuid,text)',
    'public.get_user_accessible_locations(uuid)']
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
-- is_head_office() stays callable by anon on purpose: RLS policies on public
-- tables (franchises, packages) evaluate it for anonymous visitors. It only
-- ever returns false for them.


-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Profiles
create policy "profiles: read own or head office" on public.user_profiles for select
  using (id = auth.uid() or public.is_head_office());
-- Franchisees can see head-office staff (to contact/notify them), never other franchisees
create policy "profiles: head office staff visible" on public.user_profiles for select to authenticated
  using (role in ('franchisor','admin'));
create policy "profiles: insert own" on public.user_profiles for insert
  with check (id = auth.uid() or public.is_head_office());
create policy "profiles: update own or head office" on public.user_profiles for update
  using (id = auth.uid() or public.is_head_office());

create policy "orgs: read authenticated" on public.organizations for select to authenticated using (true);
create policy "orgs: head office write" on public.organizations for all using (public.is_head_office()) with check (public.is_head_office());
create policy "org members: read own or head office" on public.organization_members for select
  using (user_id = auth.uid() or public.is_head_office());
create policy "org members: head office write" on public.organization_members for all
  using (public.is_head_office()) with check (public.is_head_office());

-- Public brand info (marketing site / apply page) + head-office managed catalog.
-- Brand-critical data: only head office writes (rule 1).
do $$
declare t text;
begin
  foreach t in array array['franchises','franchise_packages'] loop
    execute format('create policy "%1$s: public read" on public.%1$I for select using (true)', t);
    execute format('create policy "%1$s: head office write" on public.%1$I for all using (public.is_head_office()) with check (public.is_head_office())', t);
  end loop;
  foreach t in array array['product_categories','products','warehouses','inventory_levels'] loop
    execute format('create policy "%1$s: authenticated read" on public.%1$I for select to authenticated using (true)', t);
    execute format('create policy "%1$s: head office write" on public.%1$I for all using (public.is_head_office()) with check (public.is_head_office())', t);
  end loop;
  -- Head-office only tables (suppliers are hidden from franchisees by design)
  foreach t in array array['suppliers','supplier_products','supplier_contracts','supplier_performance',
                           'purchase_orders','stock_movements','approval_workflow','approval_conditions',
                           'approval_history','transaction_history','financial_transactions'] loop
    execute format('create policy "%1$s: head office" on public.%1$I for all using (public.is_head_office()) with check (public.is_head_office())', t);
  end loop;
  -- Per-user rows
  foreach t in array array['payment_methods','addresses','shopping_cart','reorder_templates','user_notification_preferences'] loop
    execute format('create policy "%1$s: own rows" on public.%1$I for all using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- Branch owners may see their own branch's transaction history and payments
create policy "financial_transactions: branch read" on public.financial_transactions for select
  using (franchise_location_id in (select public.my_location_ids()));

-- Applications: applicant sees own; head office sees all
create policy "applications: own or head office" on public.franchise_applications for select
  using (applicant_id = auth.uid() or public.is_head_office());
create policy "applications: applicant submit" on public.franchise_applications for insert
  with check (applicant_id = auth.uid());
create policy "applications: head office update" on public.franchise_applications for update
  using (public.is_head_office());

-- Branches
create policy "locations: own or head office" on public.franchise_locations for select
  using (public.is_head_office() or franchisee_id = auth.uid() or manager_id = auth.uid());
create policy "locations: head office write" on public.franchise_locations for all
  using (public.is_head_office()) with check (public.is_head_office());

-- Branch-scoped data: head office sees all, franchisee sees own branches.
create policy "inventory: branch access" on public.inventory for all
  using (public.can_access_location(location_id)) with check (public.can_access_location(location_id));
create policy "inventory_transactions: branch read" on public.inventory_transactions for select
  using (public.can_access_location(location_id));
create policy "inventory_transactions: branch insert" on public.inventory_transactions for insert
  with check (public.can_access_location(coalesce(location_id, franchise_location_id)));
create policy "inventory_reservations: branch access" on public.inventory_reservations for all
  using (public.can_access_location(location_id)) with check (public.can_access_location(location_id));

-- Sales: read/insert/update for own branch; no delete policy at all (rule 4).
create policy "sales: branch read" on public.sales_records for select
  using (public.can_access_location(franchise_location_id));
create policy "sales: branch insert" on public.sales_records for insert
  with check (public.can_access_location(coalesce(franchise_location_id, location_id)));
create policy "sales: head office correct" on public.sales_records for update
  using (public.is_head_office());

-- Orders: no delete policy (cancel via status instead).
create policy "orders: branch read" on public.orders for select
  using (public.can_access_location(franchise_location_id));
create policy "orders: branch create" on public.orders for insert
  with check (public.can_access_location(coalesce(franchise_location_id, location_id)) and created_by = auth.uid());
create policy "orders: head office update" on public.orders for update using (public.is_head_office());
-- Franchisees may only edit/cancel their order before head office acts on it
create policy "orders: branch edit while pending" on public.orders for update
  using (public.can_access_location(franchise_location_id) and status in ('draft','pending_approval'))
  with check (status in ('draft','pending_approval','cancelled'));

create policy "order_items: via order" on public.order_items for select
  using (exists (select 1 from public.orders o where o.id = order_id));
create policy "order_items: branch insert" on public.order_items for insert
  with check (exists (select 1 from public.orders o where o.id = order_id and o.status in ('draft','pending_approval')));
create policy "order_items: head office" on public.order_items for all
  using (public.is_head_office()) with check (public.is_head_office());

create policy "order_status_history: via order" on public.order_status_history for select
  using (exists (select 1 from public.orders o where o.id = order_id));
create policy "order_status_history: insert via order" on public.order_status_history for insert
  with check (exists (select 1 from public.orders o where o.id = order_id));

create policy "order_approvals: via order" on public.order_approvals for select
  using (exists (select 1 from public.orders o where o.id = order_id));
create policy "order_approvals: head office" on public.order_approvals for insert
  with check (public.is_head_office());

create policy "shipments: via order" on public.shipments for select
  using (exists (select 1 from public.orders o where o.id = order_id));
create policy "shipments: head office" on public.shipments for all
  using (public.is_head_office()) with check (public.is_head_office());

-- Billing statements: branch reads own; only head office issues/updates. No delete.
create policy "invoices: branch read" on public.invoices for select using (public.can_access_location(location_id));
create policy "invoices: head office insert" on public.invoices for insert with check (public.is_head_office());
create policy "invoices: head office update" on public.invoices for update using (public.is_head_office());
create policy "invoice_line_items: via invoice" on public.invoice_line_items for select
  using (exists (select 1 from public.invoices i where i.id = invoice_id));
create policy "invoice_line_items: head office" on public.invoice_line_items for insert with check (public.is_head_office());
create policy "payments: via invoice" on public.payments for select
  using (public.is_head_office() or exists (select 1 from public.invoices i where i.id = invoice_id));
create policy "payments: branch record" on public.payments for insert
  with check (exists (select 1 from public.invoices i where i.id = invoice_id));
create policy "payments: head office update" on public.payments for update using (public.is_head_office());

-- Notifications: recipients read/update their own; any signed-in user may send
-- (orders notify head office, approvals notify branches).
-- Senders can read what they sent (needed for insert ... returning)
create policy "notifications: own read" on public.notifications for select
  using (recipient_id = auth.uid() or sender_id = auth.uid());
create policy "notifications: own update" on public.notifications for update using (recipient_id = auth.uid());
create policy "notifications: own delete" on public.notifications for delete using (recipient_id = auth.uid());
create policy "notifications: send" on public.notifications for insert to authenticated
  with check (sender_id is null or sender_id = auth.uid());

-- Files: head office manages; branches read brand-wide assets and their own files
create policy "files: read" on public.file_storage for select to authenticated
  using (public.is_head_office() or is_public or location_id is null or public.can_access_location(location_id));
create policy "files: head office write" on public.file_storage for all
  using (public.is_head_office()) with check (public.is_head_office());
