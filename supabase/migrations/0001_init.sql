-- NextUp Phase 1 schema.
-- Principles: identity data (profiles) is separate from operational queue data;
-- every mutation goes through a SECURITY DEFINER function that checks auth.uid()
-- against trusted role records; RLS is enabled on every exposed table.

create extension if not exists pgcrypto with schema extensions;

-- ───────────────────────── reference data ─────────────────────────
create table public.service_centres (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z]{2,5}$'),
  name text not null,
  area text not null,
  opens_at time not null default '09:00',
  closes_at time not null default '17:00',
  created_at timestamptz not null default now()
);

create table public.service_types (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key in ('documents','municipal','utility')),
  prefix char(1) not null unique,
  name text not null,
  description text not null,
  avg_service_min numeric(5,2) not null check (avg_service_min between 1 and 60),
  created_at timestamptz not null default now()
);

create table public.counters (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid not null references public.service_centres(id) on delete cascade,
  number int not null check (number between 1 and 99),
  service_type_id uuid references public.service_types(id), -- null = serves every service
  is_open boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (centre_id, number)
);
create index on public.counters (centre_id);

-- ───────────────────────── identity & roles ─────────────────────────
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 80),
  phone text not null check (phone ~ '^\+?[0-9]{10,15}$'),
  phone_verified boolean not null default false,
  age int not null check (age between 1 and 120),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- trusted, server-controlled. No client write policies exist.
create table public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('citizen','staff','admin')),
  created_at timestamptz not null default now()
);

create table public.staff_assignments (
  user_id uuid not null references auth.users(id) on delete cascade,
  centre_id uuid not null references public.service_centres(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, centre_id)
);

-- ───────────────────────── appointments ─────────────────────────
create table public.appointment_slots (
  id uuid primary key default gen_random_uuid(),
  centre_id uuid not null references public.service_centres(id) on delete cascade,
  service_type_id uuid not null references public.service_types(id),
  starts_at timestamptz not null,
  capacity int not null check (capacity between 1 and 50),
  booked int not null default 0,
  constraint slot_not_overbooked check (booked between 0 and capacity),
  unique (centre_id, service_type_id, starts_at)
);
create index on public.appointment_slots (centre_id, service_type_id, starts_at);

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  ref_code text not null unique default ('A' || upper(substr(encode(extensions.gen_random_bytes(6),'hex'),1,7))),
  citizen_id uuid not null references auth.users(id) on delete cascade,
  slot_id uuid not null references public.appointment_slots(id),
  centre_id uuid not null references public.service_centres(id),
  service_type_id uuid not null references public.service_types(id),
  status text not null default 'booked' check (status in ('booked','checked_in','completed','cancelled','no_show')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- one active appointment per citizen per service
create unique index appointments_one_active on public.appointments (citizen_id, service_type_id)
  where status in ('booked','checked_in');
create index on public.appointments (centre_id, status);

-- ───────────────────────── queue ─────────────────────────
create table public.token_sequences (
  centre_id uuid not null references public.service_centres(id) on delete cascade,
  service_type_id uuid not null references public.service_types(id),
  day date not null,
  last_seq int not null default 0,
  primary key (centre_id, service_type_id, day)
);

create table public.queue_tokens (
  id uuid primary key default gen_random_uuid(),
  token_number text not null,                -- human readable, NOT a credential
  centre_id uuid not null references public.service_centres(id),
  service_type_id uuid not null references public.service_types(id),
  citizen_id uuid references auth.users(id) on delete set null, -- null for staff-issued walk-ins
  appointment_id uuid unique references public.appointments(id),
  kind text not null check (kind in ('digital','walk_in','appointment')),
  status text not null default 'waiting' check (status in ('waiting','serving','completed','skipped','cancelled')),
  counter_id uuid references public.counters(id),
  issued_day date not null default (now() at time zone 'Asia/Kolkata')::date,
  checked_in_at timestamptz not null default now(),
  called_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (centre_id, issued_day, token_number)
);
create unique index queue_tokens_one_active_per_citizen on public.queue_tokens (citizen_id)
  where citizen_id is not null and status in ('waiting','serving');
create unique index queue_tokens_one_per_counter on public.queue_tokens (counter_id)
  where status = 'serving';
create index on public.queue_tokens (centre_id, service_type_id, status, checked_in_at);

-- ───────────────────────── ML records ─────────────────────────
create table public.predictions (
  id uuid primary key default gen_random_uuid(),
  token_id uuid not null references public.queue_tokens(id) on delete cascade,
  predicted_wait_min numeric(7,2) not null check (predicted_wait_min >= 0),
  features jsonb not null,
  model_version text not null,
  is_initial boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index predictions_one_initial on public.predictions (token_id) where is_initial;

create table public.service_records (
  id uuid primary key default gen_random_uuid(),
  token_id uuid not null unique references public.queue_tokens(id) on delete cascade,
  centre_id uuid not null references public.service_centres(id),
  service_type_id uuid not null references public.service_types(id),
  counter_id uuid references public.counters(id),
  actual_wait_min numeric(7,2) not null,
  service_duration_min numeric(7,2) not null,
  predicted_wait_min numeric(7,2),
  model_version text,
  is_synthetic boolean not null default false,
  completed_at timestamptz not null default now()
);
create index on public.service_records (centre_id, service_type_id, completed_at desc);

-- Realtime signal: carries no personal data, only "centre X changed".
create table public.queue_signals (
  centre_id uuid primary key references public.service_centres(id) on delete cascade,
  version bigint not null default 0,
  updated_at timestamptz not null default now()
);

-- ───────────────────────── helper functions ─────────────────────────
create or replace function public.current_role_name() returns text
language sql stable security definer set search_path = public as $$
  select role from public.user_roles where user_id = auth.uid()
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = auth.uid() and role = 'admin')
$$;

create or replace function public.is_staff_of(p_centre uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles r
    join public.staff_assignments s on s.user_id = r.user_id
    where r.user_id = auth.uid() and r.role = 'staff' and s.centre_id = p_centre
  )
$$;

-- new auth user -> citizen profile + citizen role (staff/admin are provisioned server-side)
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  if (m->>'provisioned') is null then
    insert into public.profiles (id, full_name, phone, age)
    values (new.id, trim(m->>'full_name'), regexp_replace(m->>'phone', '[\s-]', '', 'g'), (m->>'age')::int);
  end if;
  insert into public.user_roles (user_id, role) values (new.id, 'citizen') on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.bump_signal() returns trigger
language plpgsql security definer set search_path = public as $$
declare c uuid := coalesce(new.centre_id, old.centre_id);
begin
  insert into public.queue_signals (centre_id, version, updated_at) values (c, 1, now())
  on conflict (centre_id) do update set version = queue_signals.version + 1, updated_at = now();
  return null;
end $$;

create trigger signal_tokens after insert or update or delete on public.queue_tokens
for each row execute function public.bump_signal();
create trigger signal_counters after insert or update or delete on public.counters
for each row execute function public.bump_signal();
create trigger signal_appointments after insert or update or delete on public.appointments
for each row execute function public.bump_signal();

-- ───────────────────────── RLS ─────────────────────────
alter table public.service_centres enable row level security;
alter table public.service_types enable row level security;
alter table public.counters enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.staff_assignments enable row level security;
alter table public.appointment_slots enable row level security;
alter table public.appointments enable row level security;
alter table public.token_sequences enable row level security;
alter table public.queue_tokens enable row level security;
alter table public.predictions enable row level security;
alter table public.service_records enable row level security;
alter table public.queue_signals enable row level security;

-- public reference data (non-personal)
create policy "read centres" on public.service_centres for select using (true);
create policy "read services" on public.service_types for select using (true);
create policy "read counters" on public.counters for select using (true);
create policy "read slots" on public.appointment_slots for select using (true);
create policy "read signals" on public.queue_signals for select using (true);

-- identity
create policy "own profile" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "own role" on public.user_roles for select using (user_id = auth.uid() or public.is_admin());
create policy "own assignment" on public.staff_assignments for select using (user_id = auth.uid() or public.is_admin());

-- operational rows: owner or admin. Staff read through scoped functions that strip citizen ids.
create policy "own appointments" on public.appointments for select using (citizen_id = auth.uid() or public.is_admin());
create policy "own tokens" on public.queue_tokens for select using (citizen_id = auth.uid() or public.is_admin());
create policy "admin predictions" on public.predictions for select using (public.is_admin());
create policy "admin records" on public.service_records for select using (public.is_admin());
-- token_sequences: no policies -> no direct access

-- no INSERT/UPDATE/DELETE policies anywhere: all writes go through the functions below.

-- ───────────────────────── internal helpers ─────────────────────────
create or replace function public._next_token_number(p_centre uuid, p_service uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_seq int; v_prefix char(1); v_day date := (now() at time zone 'Asia/Kolkata')::date;
begin
  insert into public.token_sequences (centre_id, service_type_id, day, last_seq)
  values (p_centre, p_service, v_day, 1)
  on conflict (centre_id, service_type_id, day) do update set last_seq = token_sequences.last_seq + 1
  returning last_seq into v_seq;
  select prefix into v_prefix from public.service_types where id = p_service;
  return v_prefix || '-' || lpad(v_seq::text, 3, '0');
end $$;
revoke all on function public._next_token_number(uuid, uuid) from public, anon, authenticated;

-- ───────────────────────── citizen operations ─────────────────────────
create or replace function public.complete_profile(p_email text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_email is null or p_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(p_email) > 254 then
    raise exception 'invalid_email';
  end if;
  update public.profiles set email = lower(trim(p_email)), updated_at = now() where id = auth.uid();
  if not found then raise exception 'profile_missing'; end if;
end $$;

create or replace function public.generate_token(p_centre uuid, p_service uuid)
returns table (token_id uuid, token_number text)
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_num text;
begin
  if auth.uid() is null or public.current_role_name() <> 'citizen' then raise exception 'forbidden'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid()) then raise exception 'profile_missing'; end if;
  if exists (select 1 from public.queue_tokens where citizen_id = auth.uid() and status in ('waiting','serving')) then
    raise exception 'active_token_exists';
  end if;
  v_num := public._next_token_number(p_centre, p_service);
  insert into public.queue_tokens (token_number, centre_id, service_type_id, citizen_id, kind)
  values (v_num, p_centre, p_service, auth.uid(), 'digital') returning id into v_id;
  return query select v_id, v_num;
end $$;

create or replace function public.cancel_token(p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.queue_tokens set status = 'cancelled'
  where id = p_token and citizen_id = auth.uid() and status = 'waiting';
  if not found then raise exception 'not_cancellable'; end if;
end $$;

create or replace function public.book_appointment(p_slot uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare s public.appointment_slots; v_id uuid;
begin
  if auth.uid() is null or public.current_role_name() <> 'citizen' then raise exception 'forbidden'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and email is not null) then
    raise exception 'email_required';
  end if;
  select * into s from public.appointment_slots where id = p_slot for update; -- serialises concurrent bookings
  if not found then raise exception 'slot_not_found'; end if;
  if s.starts_at < now() then raise exception 'slot_in_past'; end if;
  if s.booked >= s.capacity then raise exception 'slot_full'; end if;
  insert into public.appointments (citizen_id, slot_id, centre_id, service_type_id)
  values (auth.uid(), s.id, s.centre_id, s.service_type_id) returning id into v_id;
  update public.appointment_slots set booked = booked + 1 where id = s.id;
  return v_id;
exception when unique_violation then
  raise exception 'active_appointment_exists';
end $$;

create or replace function public.cancel_appointment(p_appt uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a public.appointments;
begin
  select * into a from public.appointments where id = p_appt and citizen_id = auth.uid() for update;
  if not found or a.status <> 'booked' then raise exception 'not_cancellable'; end if;
  update public.appointments set status = 'cancelled', updated_at = now() where id = a.id;
  update public.appointment_slots set booked = greatest(booked - 1, 0) where id = a.slot_id;
end $$;

-- ───────────────────────── staff operations ─────────────────────────
create or replace function public.staff_set_counter(p_counter uuid, p_open boolean) returns void
language plpgsql security definer set search_path = public as $$
declare c public.counters;
begin
  select * into c from public.counters where id = p_counter for update;
  if not found or not public.is_staff_of(c.centre_id) then raise exception 'forbidden'; end if;
  if not p_open and exists (select 1 from public.queue_tokens where counter_id = c.id and status = 'serving') then
    raise exception 'counter_busy';
  end if;
  update public.counters set is_open = p_open, updated_at = now() where id = c.id;
end $$;

-- FCFS by check-in time; SKIP LOCKED + unique(counter serving) prevent double assignment
create or replace function public.staff_call_next(p_counter uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare c public.counters; v_token uuid;
begin
  select * into c from public.counters where id = p_counter for update;
  if not found or not public.is_staff_of(c.centre_id) then raise exception 'forbidden'; end if;
  if not c.is_open then raise exception 'counter_closed'; end if;
  if exists (select 1 from public.queue_tokens where counter_id = c.id and status = 'serving') then
    raise exception 'counter_busy';
  end if;
  select id into v_token from public.queue_tokens
  where centre_id = c.centre_id and status = 'waiting'
    and (c.service_type_id is null or service_type_id = c.service_type_id)
  order by checked_in_at, created_at
  for update skip locked limit 1;
  if v_token is null then return null; end if;
  update public.queue_tokens set status = 'serving', counter_id = c.id, called_at = now() where id = v_token;
  return v_token;
end $$;

create or replace function public.staff_complete(p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t public.queue_tokens; p record;
begin
  select * into t from public.queue_tokens where id = p_token for update;
  if not found or not public.is_staff_of(t.centre_id) then raise exception 'forbidden'; end if;
  if t.status <> 'serving' then raise exception 'not_serving'; end if;
  update public.queue_tokens set status = 'completed', completed_at = now() where id = t.id;
  if t.appointment_id is not null then
    update public.appointments set status = 'completed', updated_at = now() where id = t.appointment_id;
  end if;
  select predicted_wait_min, model_version into p from public.predictions where token_id = t.id and is_initial;
  insert into public.service_records (token_id, centre_id, service_type_id, counter_id, actual_wait_min,
    service_duration_min, predicted_wait_min, model_version)
  values (t.id, t.centre_id, t.service_type_id, t.counter_id,
    round(extract(epoch from (t.called_at - t.checked_in_at)) / 60.0, 2),
    round(extract(epoch from (now() - t.called_at)) / 60.0, 2),
    p.predicted_wait_min, p.model_version);
end $$;

create or replace function public.staff_skip(p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t public.queue_tokens;
begin
  select * into t from public.queue_tokens where id = p_token for update;
  if not found or not public.is_staff_of(t.centre_id) then raise exception 'forbidden'; end if;
  if t.status not in ('waiting','serving') then raise exception 'not_skippable'; end if;
  update public.queue_tokens set status = 'skipped', completed_at = now() where id = t.id;
end $$;

create or replace function public.staff_walk_in(p_centre uuid, p_service uuid)
returns table (token_id uuid, token_number text)
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_num text;
begin
  if not public.is_staff_of(p_centre) then raise exception 'forbidden'; end if;
  v_num := public._next_token_number(p_centre, p_service);
  insert into public.queue_tokens (token_number, centre_id, service_type_id, kind)
  values (v_num, p_centre, p_service, 'walk_in') returning id into v_id;
  return query select v_id, v_num;
end $$;

create or replace function public.staff_check_in(p_centre uuid, p_ref text)
returns table (token_id uuid, token_number text)
language plpgsql security definer set search_path = public as $$
declare a public.appointments; v_id uuid; v_num text; v_start timestamptz;
begin
  if not public.is_staff_of(p_centre) then raise exception 'forbidden'; end if;
  select * into a from public.appointments where ref_code = upper(trim(p_ref)) and centre_id = p_centre for update;
  if not found then raise exception 'appointment_not_found'; end if;
  if a.status <> 'booked' then raise exception 'appointment_not_checkinable'; end if;
  select starts_at into v_start from public.appointment_slots where id = a.slot_id;
  if (v_start at time zone 'Asia/Kolkata')::date <> (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'appointment_not_today';
  end if;
  if exists (select 1 from public.queue_tokens where citizen_id = a.citizen_id and status in ('waiting','serving')) then
    raise exception 'citizen_has_active_token';
  end if;
  v_num := public._next_token_number(p_centre, a.service_type_id);
  insert into public.queue_tokens (token_number, centre_id, service_type_id, citizen_id, appointment_id, kind)
  values (v_num, p_centre, a.service_type_id, a.citizen_id, a.id, 'appointment') returning id into v_id;
  update public.appointments set status = 'checked_in', updated_at = now() where id = a.id;
  return query select v_id, v_num;
end $$;

-- staff board: tokens WITHOUT citizen identifiers
create or replace function public.staff_board(p_centre uuid)
returns table (id uuid, token_number text, service_type_id uuid, kind text, status text,
  counter_id uuid, checked_in_at timestamptz, called_at timestamptz, completed_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_staff_of(p_centre) or public.is_admin()) then raise exception 'forbidden'; end if;
  return query select t.id, t.token_number, t.service_type_id, t.kind, t.status, t.counter_id,
    t.checked_in_at, t.called_at, t.completed_at
  from public.queue_tokens t
  where t.centre_id = p_centre
    and (t.status in ('waiting','serving') or t.completed_at > now() - interval '12 hours')
  order by t.checked_in_at;
end $$;

create or replace function public.staff_upcoming_appointments(p_centre uuid)
returns table (ref_code text, service_type_id uuid, starts_at timestamptz, status text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_staff_of(p_centre) or public.is_admin()) then raise exception 'forbidden'; end if;
  return query select a.ref_code, a.service_type_id, s.starts_at, a.status
  from public.appointments a join public.appointment_slots s on s.id = a.slot_id
  where a.centre_id = p_centre and a.status = 'booked' and s.starts_at > now() - interval '2 hours'
  order by s.starts_at limit 50;
end $$;

-- ───────────────────────── aggregate (anonymous-safe) ─────────────────────────
-- Waiting counts per centre/service. Only checked-in tokens count; future appointments never do.
create or replace function public.public_queue_stats()
returns table (centre_id uuid, service_type_id uuid, waiting int, serving int, open_counters int,
  avg_service_min numeric, now_serving text)
language sql stable security definer set search_path = public as $$
  select c.id, s.id,
    (select count(*)::int from queue_tokens t where t.centre_id = c.id and t.service_type_id = s.id and t.status = 'waiting'),
    (select count(*)::int from queue_tokens t where t.centre_id = c.id and t.service_type_id = s.id and t.status = 'serving'),
    (select count(*)::int from counters k where k.centre_id = c.id and k.is_open and (k.service_type_id is null or k.service_type_id = s.id)),
    coalesce((select round(avg(r.service_duration_min), 2) from (
        select service_duration_min from service_records r
        where r.centre_id = c.id and r.service_type_id = s.id and r.service_duration_min between 0.5 and 60
        order by completed_at desc limit 20) r), s.avg_service_min),
    (select t.token_number from queue_tokens t where t.centre_id = c.id and t.service_type_id = s.id and t.status = 'serving'
      order by t.called_at desc limit 1)
  from service_centres c cross join service_types s
$$;

-- position for a citizen's own token (eligible = same centre+service, waiting, earlier check-in)
create or replace function public.my_token_position(p_token uuid)
returns table (ahead int)
language plpgsql stable security definer set search_path = public as $$
declare t public.queue_tokens;
begin
  select * into t from public.queue_tokens where id = p_token and (citizen_id = auth.uid() or public.is_admin());
  if not found then raise exception 'forbidden'; end if;
  return query select count(*)::int from public.queue_tokens q
  where q.centre_id = t.centre_id and q.service_type_id = t.service_type_id and q.status = 'waiting'
    and (q.checked_in_at, q.created_at) < (t.checked_in_at, t.created_at);
end $$;

-- ───────────────────────── admin ─────────────────────────
create or replace function public.admin_overview()
returns table (served int, served_synthetic int, avg_wait numeric, open_counters int, waiting int, citizens int, appointments_active int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return query select
    (select count(*)::int from service_records),
    (select count(*)::int from service_records where is_synthetic),
    (select round(avg(actual_wait_min), 1) from service_records),
    (select count(*)::int from counters where is_open),
    (select count(*)::int from queue_tokens where status = 'waiting'),
    (select count(*)::int from user_roles where role = 'citizen'),
    (select count(*)::int from appointments where status in ('booked','checked_in'));
end $$;

-- ───────────────────────── grants ─────────────────────────
revoke execute on all functions in schema public from public, anon;
grant execute on function public.public_queue_stats() to anon, authenticated;
grant execute on function public.current_role_name(), public.is_admin(), public.is_staff_of(uuid) to authenticated;
grant execute on function public.complete_profile(text), public.generate_token(uuid,uuid), public.cancel_token(uuid),
  public.book_appointment(uuid), public.cancel_appointment(uuid), public.my_token_position(uuid),
  public.staff_set_counter(uuid,boolean), public.staff_call_next(uuid), public.staff_complete(uuid),
  public.staff_skip(uuid), public.staff_walk_in(uuid,uuid), public.staff_check_in(uuid,text),
  public.staff_board(uuid), public.staff_upcoming_appointments(uuid), public.admin_overview() to authenticated;
revoke execute on function public._next_token_number(uuid,uuid), public.handle_new_user(), public.bump_signal()
  from authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;

-- realtime: only the personal-data-free signal table is published
alter publication supabase_realtime add table public.queue_signals;
