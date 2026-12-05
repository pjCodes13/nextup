-- Defence in depth: all writes go through SECURITY DEFINER functions, so the API roles
-- only need SELECT (still filtered by RLS). TRUNCATE in particular bypasses RLS.
revoke insert, update, delete, truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke all on public._migrations, public.token_sequences from anon, authenticated;
alter default privileges in schema public revoke insert, update, delete, truncate, references, trigger on tables from anon, authenticated;
