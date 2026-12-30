-- Only an opaque per-account revision is published, never friendship rows,
-- e-mail addresses, invite payloads, or game data.
create table public.cotanexo_inbox_signal (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 1
);
alter table public.cotanexo_inbox_signal enable row level security;
revoke all on public.cotanexo_inbox_signal from public, anon, authenticated;
grant select on public.cotanexo_inbox_signal to authenticated;
create policy inbox_signal_owner on public.cotanexo_inbox_signal
  for select to authenticated using ((select auth.uid()) = user_id);

create function cotanexo_internal.signal_inbox_change() returns trigger
language plpgsql security definer set search_path = '' as $$
declare parties uuid[] := '{}'::uuid[];
begin
  if tg_op <> 'INSERT' then
    parties := array_append(array_append(parties, old.owner_id), old.recipient_id);
  end if;
  if tg_op <> 'DELETE' then
    parties := array_append(array_append(parties, new.owner_id), new.recipient_id);
  end if;
  insert into public.cotanexo_inbox_signal as inbox(user_id)
    select u.id from auth.users u where u.id = any(parties) order by u.id
    on conflict (user_id) do update set revision = inbox.revision + 1;
  return null;
end;
$$;
revoke all on function cotanexo_internal.signal_inbox_change() from public, anon, authenticated;
create trigger friendship_inbox_change after insert or update or delete
  on cotanexo_internal.cotanexo_friends
  for each row execute function cotanexo_internal.signal_inbox_change();
create trigger sharing_inbox_change after insert or update or delete
  on public.cotanexo_invitations
  for each row execute function cotanexo_internal.signal_inbox_change();

alter publication supabase_realtime add table public.cotanexo_inbox_signal;
