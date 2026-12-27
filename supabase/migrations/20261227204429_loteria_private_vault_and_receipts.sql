create table public.loteria_vaults (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 1 check (revision > 0),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object' and snapshot->>'version' = '1' and jsonb_typeof(snapshot->'games') = 'array' and jsonb_typeof(snapshot->'pools') = 'array' and jsonb_typeof(snapshot->'draws') = 'array' and octet_length(snapshot::text) <= 10485760),
  updated_at timestamptz not null default now()
);
alter table public.loteria_vaults enable row level security;
revoke all on public.loteria_vaults from public, anon, authenticated;
grant select, insert, update, delete on public.loteria_vaults to authenticated;
create policy "vault_select_own" on public.loteria_vaults for select to authenticated using ((select auth.uid()) = user_id);
create policy "vault_insert_own" on public.loteria_vaults for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "vault_update_own" on public.loteria_vaults for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "vault_delete_own" on public.loteria_vaults for delete to authenticated using ((select auth.uid()) = user_id);
insert into storage.buckets (id,name,public,file_size_limit) values ('loteria-receipts','loteria-receipts',false,15728640);
create policy "receipt_select_own" on storage.objects for select to authenticated using (bucket_id = 'loteria-receipts' and (storage.foldername(name))[1] = (select auth.uid()::text));
create policy "receipt_insert_own" on storage.objects for insert to authenticated with check (bucket_id = 'loteria-receipts' and (storage.foldername(name))[1] = (select auth.uid()::text));
create policy "receipt_update_own" on storage.objects for update to authenticated using (bucket_id = 'loteria-receipts' and (storage.foldername(name))[1] = (select auth.uid()::text)) with check (bucket_id = 'loteria-receipts' and (storage.foldername(name))[1] = (select auth.uid()::text));
create policy "receipt_delete_own" on storage.objects for delete to authenticated using (bucket_id = 'loteria-receipts' and (storage.foldername(name))[1] = (select auth.uid()::text));
