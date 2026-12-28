-- Friendship records are only accessible through the authenticated RPCs.
create table cotanexo_internal.cotanexo_friends (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid references auth.users(id) on delete cascade,
  recipient_email text not null check (recipient_email = lower(btrim(recipient_email)) and length(recipient_email) between 3 and 320),
  nickname text not null check (length(btrim(nickname)) between 1 and 100),
  recipient_nickname text check (recipient_nickname is null or length(btrim(recipient_nickname)) between 1 and 100),
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (owner_id <> recipient_id),
  check (status = 'pending' or recipient_id is not null)
);
create unique index cotanexo_friends_pair_idx
  on cotanexo_internal.cotanexo_friends (least(owner_id, recipient_id), greatest(owner_id, recipient_id))
  where recipient_id is not null;
create unique index cotanexo_friends_unregistered_idx
  on cotanexo_internal.cotanexo_friends(owner_id,recipient_email) where recipient_id is null;
create index cotanexo_friends_recipient_idx on cotanexo_internal.cotanexo_friends(recipient_id);
create index cotanexo_friends_pending_email_idx on cotanexo_internal.cotanexo_friends(recipient_email) where recipient_id is null;
alter table cotanexo_internal.cotanexo_friends enable row level security;
revoke all on cotanexo_internal.cotanexo_friends from public, anon, authenticated;

create table cotanexo_internal.friend_rate (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  hour timestamptz not null,
  attempts integer not null check (attempts > 0)
);
alter table cotanexo_internal.friend_rate enable row level security;
revoke all on cotanexo_internal.friend_rate from public, anon, authenticated;

create function cotanexo_internal.list_friends() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); own_email text; result jsonb;
begin
  select lower(u.email) into own_email
  from auth.users u where u.id = uid and u.email_confirmed_at is not null and u.deleted_at is null;
  if own_email is null then return '[]'::jsonb; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', f.id,
    'email', case when f.owner_id = uid then coalesce(target.email, f.recipient_email) else sender.email end,
    'nickname', case when f.owner_id = uid then f.nickname else coalesce(f.recipient_nickname, split_part(sender.email,'@',1)) end,
    'status', case when f.status = 'pending' and target.id is null then 'unregistered' else f.status end,
    'incoming', f.owner_id <> uid
  ) order by f.created_at desc), '[]'::jsonb) into result
  from cotanexo_internal.cotanexo_friends f
  join auth.users sender on sender.id = f.owner_id and sender.email_confirmed_at is not null and sender.deleted_at is null
  left join lateral (
    select u.id, u.email from auth.users u
    where u.email_confirmed_at is not null and u.deleted_at is null
      and (u.id = f.recipient_id or (f.recipient_id is null and lower(u.email) = f.recipient_email))
    order by u.id limit 1
  ) target on true
  where f.owner_id = uid or target.id = uid;
  return result;
end $$;

create function cotanexo_internal.add_friend(p_email text, p_nickname text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); own_email text; email_normalized text := lower(btrim(p_email));
  alias_name text := btrim(p_nickname); target uuid; existing cotanexo_internal.cotanexo_friends; n integer; new_id uuid;
begin
  select lower(u.email) into own_email from auth.users u
    where u.id = uid and u.email_confirmed_at is not null and u.deleted_at is null;
  if own_email is null or email_normalized is null or alias_name is null
    or length(email_normalized) > 320 or email_normalized !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    or length(alias_name) not between 1 and 100 or own_email = email_normalized
  then raise exception 'Invalid friend request' using errcode = '22023'; end if;

  insert into cotanexo_internal.friend_rate as r values(uid,date_trunc('hour',now()),1)
    on conflict(owner_id) do update set hour=excluded.hour,
      attempts=case when r.hour=excluded.hour then r.attempts+1 else 1 end returning attempts into n;
  if n > 20 then raise exception 'Friend request limit reached' using errcode='P0001'; end if;

  select u.id into target from auth.users u where lower(u.email)=email_normalized
    and u.email_confirmed_at is not null and u.deleted_at is null order by u.id limit 1;
  if target = uid then raise exception 'Invalid friend request' using errcode='22023'; end if;

  -- Serialize reciprocal requests, even if an earlier request was made before signup.
  if target is not null then
    perform pg_advisory_xact_lock(hashtextextended(least(uid,target)::text || ':' || greatest(uid,target)::text, 0));
  end if;
  select f.* into existing from cotanexo_internal.cotanexo_friends f
    where (f.owner_id=uid and (f.recipient_id=target or (f.recipient_id is null and f.recipient_email=email_normalized)))
      or (f.owner_id=target and (f.recipient_id=uid or (f.recipient_id is null and f.recipient_email=own_email)))
    order by (f.recipient_id is not null) desc, f.created_at asc limit 1 for update;

  if found then
    if existing.owner_id=uid then
      update cotanexo_internal.cotanexo_friends set
        nickname=alias_name, recipient_id=coalesce(recipient_id,target),
        recipient_email=email_normalized,
        status=case when status='declined' then 'pending' else status end, updated_at=now()
      where id=existing.id;
    elsif existing.status='declined' then
      -- A declined request may be sent again in the opposite direction.
      update cotanexo_internal.cotanexo_friends set
        owner_id=uid,recipient_id=target,recipient_email=email_normalized,nickname=alias_name,
        recipient_nickname=null,status='pending',updated_at=now()
      where id=existing.id;
    else
      -- Saving an incoming friend does not silently accept the request.
      update cotanexo_internal.cotanexo_friends set recipient_id=uid,
        recipient_nickname=alias_name, updated_at=now() where id=existing.id;
    end if;
    return existing.id;
  end if;

  insert into cotanexo_internal.cotanexo_friends(owner_id,recipient_id,recipient_email,nickname)
    values(uid,target,email_normalized,alias_name)
    on conflict(owner_id,recipient_email) where recipient_id is null do update set nickname=excluded.nickname,updated_at=now()
    returning id into new_id;
  return new_id;
end $$;

create function cotanexo_internal.respond_friend(p_id uuid,p_accept boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); own_email text; sender uuid;
begin
  select lower(u.email) into own_email from auth.users u where u.id=uid
    and u.email_confirmed_at is not null and u.deleted_at is null;
  if own_email is null or p_id is null or p_accept is null then return false; end if;

  select f.owner_id into sender from cotanexo_internal.cotanexo_friends f
  where f.id=p_id and f.status='pending' and
    (f.recipient_id=uid or (f.recipient_id is null and f.recipient_email=own_email)) and f.owner_id<>uid;
  if not found then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended(least(uid,sender)::text || ':' || greatest(uid,sender)::text,0));
  update cotanexo_internal.cotanexo_friends f set recipient_id=uid,
    status=case when p_accept then 'accepted' else 'declined' end, updated_at=now()
  where f.id=p_id and f.status='pending' and f.owner_id=sender
    and (f.recipient_id=uid or (f.recipient_id is null and f.recipient_email=own_email));
  return found;
end $$;

create function public.cotanexo_list_friends() returns jsonb
language sql stable security invoker set search_path = '' as $$ select cotanexo_internal.list_friends() $$;
create function public.cotanexo_add_friend(p_email text,p_nickname text) returns uuid
language sql security invoker set search_path = '' as $$ select cotanexo_internal.add_friend(p_email,p_nickname) $$;
create function public.cotanexo_respond_friend(p_id uuid,p_accept boolean) returns boolean
language sql security invoker set search_path = '' as $$ select cotanexo_internal.respond_friend(p_id,p_accept) $$;

-- Keep the existing three-argument RPC for older cached clients; allow nickname in current clients.
alter table public.cotanexo_invitations add column recipient_nickname text
  check (recipient_nickname is null or length(btrim(recipient_nickname)) between 1 and 100);

create function cotanexo_internal.send_invite(p_kind text,p_item_id text,p_email text,p_nickname text) returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); target uuid; recipient text; sender text; item jsonb; n integer; title text;
  alias_name text := nullif(btrim(p_nickname),'');
begin
  if uid is null or p_kind is null or p_kind not in ('game','pool')
    or p_item_id is null or length(p_item_id) not between 1 and 200
    or p_email is null or length(btrim(p_email)) not between 3 and 320
    or (alias_name is not null and length(alias_name)>100) then return 'invalid'; end if;
  select email into sender from auth.users where id=uid and email_confirmed_at is not null and deleted_at is null;
  if sender is null then return 'invalid'; end if;
  -- Lock the authoritative item against concurrent deletion until the invitation is inserted.
  perform 1 from public.loteria_vaults where user_id=uid for share;
  select x into item from public.loteria_vaults v
    cross join lateral jsonb_array_elements(v.snapshot->(case when p_kind='game' then 'games' else 'pools' end)) x
    where v.user_id=uid and x->>'id'=p_item_id limit 1;
  if item is null then return 'missing_item'; end if;
  insert into cotanexo_internal.invite_rate as r values(uid,date_trunc('hour',now()),1)
    on conflict(owner_id) do update set hour=excluded.hour,
      attempts=case when r.hour=excluded.hour then r.attempts+1 else 1 end returning attempts into n;
  if n>20 then return 'rate_limit'; end if;
  select id,email into target,recipient from auth.users where lower(email)=lower(btrim(p_email))
    and email_confirmed_at is not null and deleted_at is null limit 1;
  if target is null then return 'not_found'; end if;
  if target=uid then return 'self'; end if;
  title := case when p_kind='pool' then item->>'name' else concat(item->>'mode',' · ',item->>'contest') end;
  if nullif(btrim(title),'') is null then return 'invalid'; end if;
  insert into public.cotanexo_invitations as i(owner_id,recipient_id,owner_email,recipient_email,kind,item_id,label,recipient_nickname)
    values(uid,target,sender,recipient,p_kind,p_item_id,left(title,200),alias_name)
    on conflict(owner_id,recipient_id,kind,item_id) do update set
      status='pending',paid=false,updated_at=now(),label=excluded.label,
      owner_email=excluded.owner_email,recipient_email=excluded.recipient_email,
      recipient_nickname=excluded.recipient_nickname
    where i.status in ('declined','revoked');
  if not found then return 'already'; end if;
  return 'sent';
end $$;

create or replace function cotanexo_internal.send_invite(p_kind text,p_item_id text,p_email text) returns text
language sql security invoker set search_path = '' as $$
  select cotanexo_internal.send_invite(p_kind,p_item_id,p_email,null::text)
$$;
create function public.cotanexo_send_invite(p_kind text,p_item_id text,p_email text,p_nickname text) returns text
language sql security invoker set search_path='' as $$
  select cotanexo_internal.send_invite(p_kind,p_item_id,p_email,p_nickname)
$$;

-- Revoke active invitations when their authoritative game or pool is removed.
create function cotanexo_internal.revoke_removed_invites() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='DELETE' then
    update public.cotanexo_invitations set status='revoked',updated_at=now()
    where owner_id=old.user_id and status in ('pending','accepted');
    return old;
  end if;
  if new.snapshot->'games' is distinct from old.snapshot->'games'
     or new.snapshot->'pools' is distinct from old.snapshot->'pools' then
    update public.cotanexo_invitations i set status='revoked',updated_at=now()
    where i.owner_id=new.user_id and i.status in ('pending','accepted')
      and not exists (select 1 from jsonb_array_elements(new.snapshot->(case when i.kind='game' then 'games' else 'pools' end)) x
        where x->>'id'=i.item_id);
  end if;
  return new;
end $$;
create trigger cotanexo_revoke_removed_invites after update of snapshot or delete on public.loteria_vaults
for each row execute function cotanexo_internal.revoke_removed_invites();

-- The earlier CHECK allowed missing JSON keys via SQL NULL.
alter table public.loteria_vaults add constraint loteria_vault_snapshot_required
  check ((jsonb_typeof(snapshot)='object' and snapshot->>'version'='1'
    and jsonb_typeof(snapshot->'games')='array'
    and jsonb_typeof(snapshot->'pools')='array'
    and jsonb_typeof(snapshot->'draws')='array') is true) not valid;
alter table public.loteria_vaults validate constraint loteria_vault_snapshot_required;

revoke all on function cotanexo_internal.list_friends(), cotanexo_internal.add_friend(text,text),
  cotanexo_internal.respond_friend(uuid,boolean), cotanexo_internal.send_invite(text,text,text,text),
  cotanexo_internal.revoke_removed_invites()
  from public, anon, authenticated;
grant execute on function cotanexo_internal.list_friends(), cotanexo_internal.add_friend(text,text),
  cotanexo_internal.respond_friend(uuid,boolean), cotanexo_internal.send_invite(text,text,text,text) to authenticated;
revoke all on function public.cotanexo_list_friends(), public.cotanexo_add_friend(text,text),
  public.cotanexo_respond_friend(uuid,boolean), public.cotanexo_send_invite(text,text,text,text)
  from public, anon, authenticated;
grant execute on function public.cotanexo_list_friends(), public.cotanexo_add_friend(text,text),
  public.cotanexo_respond_friend(uuid,boolean), public.cotanexo_send_invite(text,text,text,text) to authenticated;
notify pgrst, 'reload schema';
