-- =============================================================================
-- Lead Desk – Insurance Lead Manager
-- Supabase PostgreSQL Schema, Triggers & Row Level Security (RLS) Policies
-- =============================================================================
-- Run this entire script in the Supabase SQL Editor (Dashboard -> SQL Editor).
-- It is idempotent and safe to re-run on an existing database.
-- =============================================================================

-- Required for gen_random_uuid() (enabled by default on Supabase)
create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. Helper trigger function for updated_at timestamps
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. User profiles table (1:1 with auth.users)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  email text check (email is null or char_length(email) <= 254),
  phone text check (phone is null or char_length(phone) <= 30),
  agency_name text check (agency_name is null or char_length(agency_name) <= 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row
  execute function public.set_updated_at();

-- Automatically provision a profile row whenever a new auth user signs up.
-- Works securely even when email confirmation is enabled (no session yet).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email, phone, agency_name)
  values (
    new.id,
    left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 120),
    new.email,
    nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'phone', '')), 30), ''),
    nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'agency_name', '')), 160), '')
  )
  on conflict (id) do update
    set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- Keep profile email synced if the user changes their email in Supabase Auth.
create or replace function public.sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles
      set email = new.email,
          updated_at = now()
      where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_updated on auth.users;
create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row
  execute function public.sync_profile_email();

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.sync_profile_email() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Leads table (strictly scoped to auth.uid())
-- -----------------------------------------------------------------------------
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  legacy_id text check (legacy_id is null or char_length(legacy_id) <= 100),
  name text not null check (char_length(btrim(name)) between 1 and 200),
  phone text not null check (char_length(regexp_replace(phone, '\D', '', 'g')) >= 10 and char_length(phone) <= 32),
  email text check (email is null or email = '' or char_length(email) <= 254),
  city text check (city is null or char_length(city) <= 120),
  product text not null default 'Term life' check (
    product in (
      'Term life',
      'Life / savings',
      'Health',
      'Motor',
      'Investment / ULIP',
      'Pension',
      'Home',
      'Travel',
      'Business'
    )
  ),
  source text not null default 'Referral' check (
    source in (
      'Referral',
      'Walk-in',
      'Social media',
      'Website',
      'Cold call',
      'Event',
      'Other'
    )
  ),
  status text not null default 'New' check (
    status in (
      'New',
      'Contacted',
      'Follow-up',
      'Proposal sent',
      'Won',
      'Lost'
    )
  ),
  budget numeric(14, 2) not null default 0 check (budget >= 0 and budget <= 999999999999.99),
  followup date,
  notes text check (notes is null or char_length(notes) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_leads_updated_at on public.leads;
create trigger trg_leads_updated_at
  before update on public.leads
  for each row
  execute function public.set_updated_at();

-- Prevent duplicate imports of the same localStorage lead per user.
-- Non-partial unique constraint is required so PostgREST/Supabase JS
-- `upsert(..., { onConflict: 'user_id,legacy_id' })` resolves cleanly.
-- PostgreSQL allows multiple NULL legacy_id rows by default (NULL != NULL).
drop index if exists public.leads_user_legacy_id_uidx;
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'leads_user_legacy_id_key'
      and conrelid = 'public.leads'::regclass
  ) then
    alter table public.leads
      add constraint leads_user_legacy_id_key unique (user_id, legacy_id);
  end if;
end;
$$;

-- Performance indexes for common dashboard queries & filters
create index if not exists leads_user_followup_created_idx
  on public.leads (user_id, followup asc nulls last, created_at desc);

create index if not exists leads_user_status_idx
  on public.leads (user_id, status);

create index if not exists leads_user_product_idx
  on public.leads (user_id, product);

-- -----------------------------------------------------------------------------
-- 4. Prevent anonymous access & enforce Row Level Security (RLS)
-- -----------------------------------------------------------------------------
revoke all on table public.profiles from public, anon;
revoke all on table public.leads from public, anon;

grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.leads to authenticated;

alter table public.profiles enable row level security;
alter table public.leads enable row level security;

-- Force profiles email column to stay aligned with auth.users on client updates
create or replace function public.protect_profile_email()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.role() = 'authenticated' then
    new.id = old.id;
    new.email = old.email;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_protect_fields on public.profiles;
create trigger trg_profiles_protect_fields
  before update on public.profiles
  for each row
  execute function public.protect_profile_email();

-- Force leads ownership (user_id) to be immutable for authenticated users
create or replace function public.protect_lead_owner()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if auth.role() = 'authenticated' and new.user_id is distinct from old.user_id then
    raise exception 'Cannot reassign lead ownership.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_leads_protect_owner on public.leads;
create trigger trg_leads_protect_owner
  before update on public.leads
  for each row
  execute function public.protect_lead_owner();

-- Profiles RLS policies
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles
  for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own"
  on public.profiles
  for delete
  to authenticated
  using (auth.uid() = id);

-- Leads RLS policies
drop policy if exists "leads_select_own" on public.leads;
create policy "leads_select_own"
  on public.leads
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "leads_insert_own" on public.leads;
create policy "leads_insert_own"
  on public.leads
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "leads_update_own" on public.leads;
create policy "leads_update_own"
  on public.leads
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "leads_delete_own" on public.leads;
create policy "leads_delete_own"
  on public.leads
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- =============================================================================
-- Done! Verify in Supabase Dashboard -> Authentication -> Policies that
-- both `profiles` and `leads` show RLS enabled with 4 policies each.
-- =============================================================================
