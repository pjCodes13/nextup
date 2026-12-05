-- Fictional reference data for the NextUp demo. Re-runnable.
insert into public.service_centres (code, name, area) values
  ('NRTH', 'Northgate Citizen Service Centre', 'Northgate Ward'),
  ('LKSD', 'Lakeside Civic Help Desk', 'Lakeside Ward')
on conflict (code) do nothing;

insert into public.service_types (key, prefix, name, description, avg_service_min) values
  ('documents', 'D', 'Document Assistance', 'Certificates, ID paperwork and attestation help', 12),
  ('municipal', 'M', 'Municipal Services', 'Property tax, trade licences and civic requests', 9),
  ('utility',   'U', 'Utility Services', 'Water, electricity bill queries and new connections', 6)
on conflict (key) do nothing;

-- counters: 1 per service + 1 general counter per centre
insert into public.counters (centre_id, number, service_type_id, is_open)
select c.id, s.n, st.id, s.n <= 2
from public.service_centres c
cross join (values (1,'documents'),(2,'municipal'),(3,'utility')) as s(n, key)
join public.service_types st on st.key = s.key
on conflict (centre_id, number) do nothing;
insert into public.counters (centre_id, number, service_type_id, is_open)
select c.id, 4, null, c.code = 'NRTH' from public.service_centres c
on conflict (centre_id, number) do nothing;

-- appointment slots: next 14 days, Mon–Sat, 09:00–16:30 IST every 30 min, capacity 3
insert into public.appointment_slots (centre_id, service_type_id, starts_at, capacity)
select c.id, st.id, (d::date + tt.t)::timestamp at time zone 'Asia/Kolkata', 3
from public.service_centres c
cross join public.service_types st
cross join generate_series((now() at time zone 'Asia/Kolkata')::date, (now() at time zone 'Asia/Kolkata')::date + 13, interval '1 day') d
cross join (select time '09:00' + n * interval '30 minutes' as t from generate_series(0, 15) n) tt
where extract(isodow from d) < 7
on conflict (centre_id, service_type_id, starts_at) do nothing;
