-- Anonymous-safe total: citizens served today (IST) across all centres.
-- Returns a single count; synthetic demo records are excluded.
create or replace function public.public_served_today() returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int
  from queue_tokens t
  where t.status = 'completed'
    and (t.completed_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date
    and not exists (select 1 from service_records r where r.token_id = t.id and r.is_synthetic)
$$;
revoke all on function public.public_served_today() from public;
grant execute on function public.public_served_today() to anon, authenticated;
