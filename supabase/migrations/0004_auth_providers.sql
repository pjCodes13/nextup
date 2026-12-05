-- Real email sign-up (with confirmation) and Google sign-in.
-- Google gives a name and a verified email but no phone/age, so those become optional
-- at creation time and are collected on the profile page. Role is still always 'citizen'.

alter table public.profiles alter column phone drop not null;
alter table public.profiles alter column age drop not null;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_name text := coalesce(nullif(trim(m->>'full_name'), ''), nullif(trim(m->>'name'), ''), split_part(new.email, '@', 1));
  v_phone text := nullif(regexp_replace(coalesce(m->>'phone', ''), '[\s-]', '', 'g'), '');
  v_age int := case when (m->>'age') ~ '^\d{1,3}$' then (m->>'age')::int end;
begin
  if (m->>'provisioned') is null then
    if char_length(v_name) < 2 then v_name := 'Citizen'; end if;
    insert into public.profiles (id, full_name, phone, age, email)
    values (new.id, left(v_name, 80), v_phone, v_age, lower(new.email));
  end if;
  insert into public.user_roles (user_id, role) values (new.id, 'citizen') on conflict do nothing;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- profile completion now also accepts phone and age (needed for Google sign-ins)
drop function if exists public.complete_profile(text);
create or replace function public.complete_profile(p_email text, p_phone text default null, p_age int default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '[\s-]', '', 'g'), '');
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_email is null or p_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(p_email) > 254 then
    raise exception 'invalid_email';
  end if;
  if v_phone is not null and v_phone !~ '^\+?[0-9]{10,15}$' then raise exception 'invalid_phone'; end if;
  if p_age is not null and (p_age < 1 or p_age > 120) then raise exception 'invalid_age'; end if;
  update public.profiles
     set email = lower(trim(p_email)),
         phone = coalesce(v_phone, phone),
         age = coalesce(p_age, age),
         updated_at = now()
   where id = auth.uid();
  if not found then raise exception 'profile_missing'; end if;
end $$;
revoke execute on function public.complete_profile(text, text, int) from public, anon;
grant execute on function public.complete_profile(text, text, int) to authenticated;
