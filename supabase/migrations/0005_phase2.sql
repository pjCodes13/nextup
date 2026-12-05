-- Phase 2: customer-care tickets (P2), citizen history (P6), rescheduling (P9). Additive only.

-- ───────────── P2: support tickets ─────────────
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_no text not null unique default ('T' || upper(substr(encode(extensions.gen_random_bytes(5), 'hex'), 1, 7))),
  citizen_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('booking', 'token', 'account', 'feedback', 'other')),
  subject text not null check (char_length(subject) between 3 and 120),
  description text not null check (char_length(description) between 10 and 2000),
  token_id uuid references public.queue_tokens(id) on delete set null,
  appointment_id uuid references public.appointments(id) on delete set null,
  status text not null default 'submitted' check (status in ('submitted', 'in_progress', 'resolved')),
  admin_response text check (admin_response is null or char_length(admin_response) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.support_tickets (citizen_id, created_at desc);
create index on public.support_tickets (status, created_at desc);
alter table public.support_tickets enable row level security;
create policy "own or admin tickets" on public.support_tickets for select using (citizen_id = auth.uid() or public.is_admin());
revoke insert, update, delete, truncate, references, trigger on public.support_tickets from anon, authenticated;

create or replace function public.submit_ticket(p_category text, p_subject text, p_description text,
  p_token uuid default null, p_appointment uuid default null) returns text
language plpgsql security definer set search_path = public as $$
declare v_no text; v_open int;
begin
  if auth.uid() is null or public.current_role_name() <> 'citizen' then raise exception 'forbidden'; end if;
  -- linked token/appointment must belong to the caller
  if p_token is not null and not exists (select 1 from queue_tokens where id = p_token and citizen_id = auth.uid()) then
    raise exception 'forbidden';
  end if;
  if p_appointment is not null and not exists (select 1 from appointments where id = p_appointment and citizen_id = auth.uid()) then
    raise exception 'forbidden';
  end if;
  select count(*) into v_open from support_tickets where citizen_id = auth.uid() and status <> 'resolved';
  if v_open >= 5 then raise exception 'too_many_open_tickets'; end if;
  insert into support_tickets (citizen_id, category, subject, description, token_id, appointment_id)
  values (auth.uid(), p_category, trim(p_subject), trim(p_description), p_token, p_appointment)
  returning ticket_no into v_no;
  return v_no;
end $$;

create or replace function public.admin_update_ticket(p_ticket uuid, p_status text, p_response text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_status not in ('submitted', 'in_progress', 'resolved') then raise exception 'invalid_status'; end if;
  update support_tickets
     set status = p_status,
         admin_response = coalesce(nullif(trim(p_response), ''), admin_response),
         updated_at = now()
   where id = p_ticket;
  if not found then raise exception 'ticket_not_found'; end if;
end $$;

-- ───────────── P6: history (own records only; includes the recorded wait) ─────────────
create or replace function public.my_history()
returns table (kind text, ref text, centre_id uuid, service_type_id uuid, status text, at timestamptz,
  checked_in_at timestamptz, completed_at timestamptz, wait_min numeric, service_min numeric)
language sql stable security definer set search_path = public as $$
  select 'token', t.token_number, t.centre_id, t.service_type_id, t.status, coalesce(t.completed_at, t.checked_in_at),
         t.checked_in_at, t.completed_at, r.actual_wait_min, r.service_duration_min
    from queue_tokens t left join service_records r on r.token_id = t.id
   where t.citizen_id = auth.uid() and t.status in ('completed', 'skipped', 'cancelled')
  union all
  select 'appointment', a.ref_code, a.centre_id, a.service_type_id, a.status, s.starts_at,
         null, null, null, null
    from appointments a join appointment_slots s on s.id = a.slot_id
   where a.citizen_id = auth.uid() and a.status in ('completed', 'cancelled', 'no_show')
  order by 6 desc
  limit 100
$$;

-- ───────────── P9: atomic reschedule ─────────────
create or replace function public.reschedule_appointment(p_appt uuid, p_new_slot uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a appointments; s_new appointment_slots; v_first uuid; v_second uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into a from appointments where id = p_appt and citizen_id = auth.uid() for update;
  if not found or a.status <> 'booked' then raise exception 'not_reschedulable'; end if;
  if a.slot_id = p_new_slot then raise exception 'same_slot'; end if;
  -- lock both slots in a fixed order so concurrent reschedules cannot deadlock
  v_first := least(a.slot_id, p_new_slot); v_second := greatest(a.slot_id, p_new_slot);
  perform 1 from appointment_slots where id = v_first for update;
  perform 1 from appointment_slots where id = v_second for update;
  select * into s_new from appointment_slots where id = p_new_slot;
  if not found then raise exception 'slot_not_found'; end if;
  if s_new.centre_id <> a.centre_id or s_new.service_type_id <> a.service_type_id then raise exception 'slot_mismatch'; end if;
  if s_new.starts_at < now() then raise exception 'slot_in_past'; end if;
  if s_new.booked >= s_new.capacity then raise exception 'slot_full'; end if;
  -- all or nothing: if any step fails, the original booking is untouched
  update appointment_slots set booked = booked + 1 where id = p_new_slot;
  update appointment_slots set booked = greatest(booked - 1, 0) where id = a.slot_id;
  update appointments set slot_id = p_new_slot, updated_at = now() where id = a.id;
end $$;

revoke execute on function public.submit_ticket(text, text, text, uuid, uuid), public.admin_update_ticket(uuid, text, text),
  public.my_history(), public.reschedule_appointment(uuid, uuid) from public, anon;
grant execute on function public.submit_ticket(text, text, text, uuid, uuid), public.admin_update_ticket(uuid, text, text),
  public.my_history(), public.reschedule_appointment(uuid, uuid) to authenticated;
