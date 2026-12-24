-- =====================================================================
-- Crackly — Phase 1 Database Schema, Security Triggers & RLS (₹0 Setup)
-- Safe to re-run in Supabase Dashboard -> SQL Editor
-- =====================================================================

-- Needed for gen_random_uuid() on Postgres
create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. Helper: auto-update updated_at column
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Profiles (student details & study defaults)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  email text,
  -- Optional unverified contact number (Phase 1); verified +91 OTP comes in Phase 5
  phone text,
  phone_verified boolean not null default false,
  class_level smallint check (class_level between 1 and 12),
  board text not null default 'CBSE' check (board in ('CBSE', 'ICSE', 'STATE', 'OTHER')),
  stream text check (stream is null or stream in ('science', 'commerce', 'arts', 'languages-electives')),
  preferred_language text not null default 'hinglish' check (preferred_language in ('hinglish', 'english', 'hindi')),
  preferred_teacher text not null default 'aarav' check (preferred_teacher in ('aarav', 'ananya')),
  exam_mode text not null default 'board' check (exam_mode in ('board', 'competitive')),
  onboarding_completed boolean not null default false,
  role text not null default 'student' check (role in ('student', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Prevent browser users from escalating role or spoofing phone_verified
create or replace function public.guard_profiles_write()
returns trigger
language plpgsql
as $$
begin
  if coalesce(auth.role(), '') in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.role := 'student';
      new.phone_verified := false;
    elsif tg_op = 'UPDATE' then
      if new.id is distinct from old.id then
        raise exception 'Cannot modify profile id';
      end if;
      if new.role is distinct from old.role then
        raise exception 'Cannot modify role';
      end if;
      if new.phone_verified is distinct from old.phone_verified then
        raise exception 'Cannot modify phone verification status';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_profiles_guard on public.profiles;
create trigger trg_profiles_guard
  before insert or update on public.profiles
  for each row execute function public.guard_profiles_write();

-- ---------------------------------------------------------------------
-- 3. User Consents (Terms, Privacy, Age / DPDP Minor Consent, Cookies)
-- ---------------------------------------------------------------------
create table if not exists public.user_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  terms_version text not null default '1.0',
  privacy_version text not null default '1.0',
  terms_accepted_at timestamptz,
  privacy_accepted_at timestamptz,
  date_of_birth date,
  is_minor boolean,
  parent_email text,
  parent_consent_requested_at timestamptz,
  parent_verified_at timestamptz,
  cookie_pref text not null default 'essential_only' check (cookie_pref in ('essential_only', 'accepted_all')),
  cookie_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_user_consents_updated_at on public.user_consents;
create trigger trg_user_consents_updated_at
  before update on public.user_consents
  for each row execute function public.set_updated_at();

-- Compute is_minor from DOB & block browser users from self-verifying parent consent
create or replace function public.guard_user_consents_write()
returns trigger
language plpgsql
as $$
begin
  if new.date_of_birth is not null then
    new.is_minor := (new.date_of_birth > (current_date - interval '18 years')::date);
  end if;

  if coalesce(auth.role(), '') in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then
      new.parent_verified_at := null;
    elsif tg_op = 'UPDATE' then
      if new.user_id is distinct from old.user_id then
        raise exception 'Cannot modify consent owner';
      end if;
      if new.parent_verified_at is distinct from old.parent_verified_at then
        raise exception 'Cannot self-verify parental consent';
      end if;
      if old.date_of_birth is not null and new.date_of_birth is distinct from old.date_of_birth then
        raise exception 'Date of birth cannot be changed directly; contact support';
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_user_consents_guard on public.user_consents;
create trigger trg_user_consents_guard
  before insert or update on public.user_consents
  for each row execute function public.guard_user_consents_write();

-- ---------------------------------------------------------------------
-- 4. Subscriptions (server/admin-managed only; editable free defaults)
-- ---------------------------------------------------------------------
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  plan_id text not null default 'free' check (plan_id in ('free', 'monthly_pass', 'exam_pass', 'pro_annual')),
  status text not null default 'active' check (status in ('active', 'expired', 'cancelled', 'pending')),
  daily_doubt_limit integer not null default 5 check (daily_doubt_limit >= 0),
  daily_web_search_limit integer not null default 2 check (daily_web_search_limit >= 0),
  daily_scan_limit integer not null default 3 check (daily_scan_limit >= 0),
  max_devices integer not null default 2 check (max_devices between 1 and 5),
  started_at timestamptz not null default now(),
  expires_at timestamptz,
  payment_provider text check (payment_provider is null or payment_provider in ('manual_upi', 'razorpay', 'cashfree', 'admin_grant')),
  payment_ref text,
  amount_inr numeric(10, 2),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_subscriptions_status_expires
  on public.subscriptions (status, expires_at);

drop trigger if exists trg_subscriptions_updated_at on public.subscriptions;
create trigger trg_subscriptions_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 5. Usage Logs (daily IST quota tracking; server-write only)
-- ---------------------------------------------------------------------
create table if not exists public.usage_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date_key date not null default ((now() at time zone 'Asia/Kolkata')::date),
  action text not null check (action in ('teach_doubt', 'web_search', 'scan', 'diagram', 'speak', 'practice_test')),
  count integer not null default 0 check (count >= 0),
  updated_at timestamptz not null default now(),
  unique (user_id, date_key, action)
);

create index if not exists idx_usage_logs_user_date
  on public.usage_logs (user_id, date_key);

drop trigger if exists trg_usage_logs_updated_at on public.usage_logs;
create trigger trg_usage_logs_updated_at
  before update on public.usage_logs
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 6. User Devices (session tracking for account-sharing protection)
-- ---------------------------------------------------------------------
create table if not exists public.user_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  device_token_hash text not null,
  device_label text,
  user_agent text,
  last_active_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, device_token_hash)
);

create index if not exists idx_user_devices_user
  on public.user_devices (user_id);

-- ---------------------------------------------------------------------
-- 7. Row Level Security (RLS) Policies
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_consents enable row level security;
alter table public.subscriptions enable row level security;
alter table public.usage_logs enable row level security;
alter table public.user_devices enable row level security;

-- profiles: read/insert/update own row only
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- user_consents: read/insert/update own row only (parent_verified_at guarded by trigger)
drop policy if exists "user_consents_select_own" on public.user_consents;
create policy "user_consents_select_own"
  on public.user_consents for select
  using (auth.uid() = user_id);

drop policy if exists "user_consents_insert_own" on public.user_consents;
create policy "user_consents_insert_own"
  on public.user_consents for insert
  with check (auth.uid() = user_id);

drop policy if exists "user_consents_update_own" on public.user_consents;
create policy "user_consents_update_own"
  on public.user_consents for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- subscriptions: READ ONLY for students; writes strictly via service_role / SQL editor
drop policy if exists "subscriptions_select_own" on public.subscriptions;
create policy "subscriptions_select_own"
  on public.subscriptions for select
  using (auth.uid() = user_id);

-- usage_logs: READ ONLY for students; increments strictly via service_role RPC
drop policy if exists "usage_logs_select_own" on public.usage_logs;
create policy "usage_logs_select_own"
  on public.usage_logs for select
  using (auth.uid() = user_id);

-- user_devices: students can inspect & remove their own logged-in devices
drop policy if exists "user_devices_select_own" on public.user_devices;
create policy "user_devices_select_own"
  on public.user_devices for select
  using (auth.uid() = user_id);

drop policy if exists "user_devices_delete_own" on public.user_devices;
create policy "user_devices_delete_own"
  on public.user_devices for delete
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------
-- 8. Auto-provision profile + free plan on every new auth signup
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      nullif(split_part(coalesce(new.email, ''), '@', 1), '')
    )
  )
  on conflict (id) do nothing;

  insert into public.subscriptions (
    user_id,
    plan_id,
    status,
    daily_doubt_limit,
    daily_web_search_limit,
    daily_scan_limit,
    max_devices
  )
  values (new.id, 'free', 'active', 5, 2, 3, 2)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill existing auth users (safe for already-created test accounts)
insert into public.profiles (id, email, full_name)
select
  u.id,
  u.email,
  coalesce(
    u.raw_user_meta_data ->> 'full_name',
    u.raw_user_meta_data ->> 'name',
    nullif(split_part(coalesce(u.email, ''), '@', 1), '')
  )
from auth.users u
on conflict (id) do nothing;

insert into public.subscriptions (
  user_id,
  plan_id,
  status,
  daily_doubt_limit,
  daily_web_search_limit,
  daily_scan_limit,
  max_devices
)
select u.id, 'free', 'active', 5, 2, 3, 2
from auth.users u
on conflict (user_id) do nothing;

-- ---------------------------------------------------------------------
-- 9. Atomic Quota RPC (ready for Phase 3 server API routes)
-- ---------------------------------------------------------------------
create or replace function public.consume_user_quota(
  p_user_id uuid,
  p_action text,
  p_default_limit integer default null
)
returns table (
  allowed boolean,
  used integer,
  quota_limit integer,
  plan_id text,
  remaining integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_bucket text;
  v_plan_id text := 'free';
  v_fallback integer;
  v_limit integer;
  v_sub public.subscriptions%rowtype;
  v_used integer := 0;
begin
  -- Combine 'teach' and 'doubt' into one shared daily pool
  v_bucket := case
    when p_action in ('teach', 'doubt', 'teach_doubt') then 'teach_doubt'
    else p_action
  end;

  if v_bucket not in ('teach_doubt', 'web_search', 'scan', 'diagram', 'speak', 'practice_test') then
    raise exception 'Invalid quota action: %', p_action;
  end if;

  v_fallback := coalesce(
    p_default_limit,
    case
      when v_bucket = 'teach_doubt' then 5
      when v_bucket = 'web_search' then 2
      when v_bucket = 'scan' then 3
      else 10
    end
  );

  select *
  into v_sub
  from public.subscriptions s
  where s.user_id = p_user_id;

  if found and v_sub.status = 'active' and (v_sub.expires_at is null or v_sub.expires_at > now()) then
    v_plan_id := v_sub.plan_id;
    v_limit := case
      when v_bucket = 'teach_doubt' then v_sub.daily_doubt_limit
      when v_bucket = 'web_search' then v_sub.daily_web_search_limit
      when v_bucket = 'scan' then v_sub.daily_scan_limit
      else v_fallback
    end;
  else
    v_plan_id := 'free';
    v_limit := v_fallback;
  end if;

  insert into public.usage_logs (user_id, date_key, action, count)
  values (p_user_id, v_today, v_bucket, 0)
  on conflict (user_id, date_key, action) do nothing;

  -- Row-locked atomic increment prevents parallel-tab bypass
  update public.usage_logs u
  set count = u.count + 1,
      updated_at = now()
  where u.user_id = p_user_id
    and u.date_key = v_today
    and u.action = v_bucket
    and u.count < v_limit
  returning u.count into v_used;

  if found then
    return query select true, v_used, v_limit, v_plan_id, greatest(0, v_limit - v_used);
  else
    select u.count
    into v_used
    from public.usage_logs u
    where u.user_id = p_user_id
      and u.date_key = v_today
      and u.action = v_bucket;

    return query select false, coalesce(v_used, 0), v_limit, v_plan_id, 0;
  end if;
end;
$$;

-- Restrict RPC strictly to server-side service_role
revoke all on function public.consume_user_quota(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.consume_user_quota(uuid, text, integer) to service_role;