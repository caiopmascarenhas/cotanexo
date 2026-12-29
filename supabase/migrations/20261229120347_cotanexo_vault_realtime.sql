-- The existing owner-only RLS SELECT policy also protects INSERT/UPDATE
-- Realtime events. Clients subscribe with their own user_id and refetch
-- through the ordinary authenticated, revision-aware API.
alter publication supabase_realtime add table public.loteria_vaults;
