-- The snapshot is authoritative for active pool membership. Historical allocations
-- and ledger entries remain intact; revoking membership removes active access.
create function cotanexo_internal.patch_pool_member(p_snapshot jsonb,p_friend text,p_pool text,p_paid boolean)
returns jsonb language sql immutable set search_path='' as $$
 select jsonb_set(jsonb_set(p_snapshot,'{games}',coalesce((
   select jsonb_agg(case when p_paid is null and g->'poolAllocation' is null and old_pool.p is not null then
     jsonb_set(g,'{poolAllocation}',jsonb_build_object('totalShares',old_pool.p->'totalShares',
       'participants',old_pool.p->'participants','contributionMode',coalesce(old_pool.p->'contributionMode','"shares"'::jsonb)))
     else g end order by gi)
   from jsonb_array_elements(p_snapshot->'games') with ordinality as games(g,gi)
   left join lateral (select p from jsonb_array_elements(p_snapshot->'pools') p
       where p->>'id'=g->>'poolId' and (p_pool is null or p->>'id'=p_pool)
       and exists(select 1 from jsonb_array_elements(p->'participants') m where m->>'id'=p_friend) limit 1) old_pool on true
 ),'[]'::jsonb)),'{pools}',coalesce((
   select jsonb_agg(case when p_pool is null or p->>'id'=p_pool then
     jsonb_set(p,'{participants}',coalesce((
       select jsonb_agg(case when m->>'id'=p_friend and p_paid is not null then
         jsonb_set(m,'{contributionPaid}',to_jsonb(p_paid)) else m end order by mi)
       from jsonb_array_elements(p->'participants') with ordinality as members(m,mi)
       where p_paid is not null or m->>'id'<>p_friend
     ),'[]'::jsonb)) else p end order by pi)
   from jsonb_array_elements(p_snapshot->'pools') with ordinality as pools(p,pi)
 ),'[]'::jsonb))
$$;

create function cotanexo_internal.remove_friend(p_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); f cotanexo_internal.cotanexo_friends; target uuid;
begin
 if uid is null or p_id is null then return false; end if;
 select * into f from cotanexo_internal.cotanexo_friends where id=p_id;
 if not found then return false; end if;
 select coalesce(f.recipient_id,(select u.id from auth.users u
   where lower(u.email)=f.recipient_email and u.email_confirmed_at is not null and u.deleted_at is null limit 1)) into target;
 if uid<>f.owner_id and uid is distinct from target then return false; end if;
 if target is not null then
   perform pg_advisory_xact_lock(hashtextextended(least(f.owner_id,target)::text||':'||greatest(f.owner_id,target)::text,0));
 end if;
 -- Serialize all writes to the parties' vaults before touching invitations.
 perform 1 from public.loteria_vaults where user_id in (f.owner_id,target) order by user_id for update;
 select * into f from cotanexo_internal.cotanexo_friends where id=p_id for update;
 if not found then return false; end if;
 target:=coalesce(f.recipient_id,(select u.id from auth.users u
   where lower(u.email)=f.recipient_email and u.email_confirmed_at is not null and u.deleted_at is null limit 1));
 if uid<>f.owner_id and uid is distinct from target then return false; end if;
 update public.loteria_vaults v set snapshot=cotanexo_internal.patch_pool_member(v.snapshot,p_id::text,null,null),
    revision=v.revision+1,updated_at=now()
 where v.user_id in (f.owner_id,target) and v.snapshot is distinct from
    cotanexo_internal.patch_pool_member(v.snapshot,p_id::text,null,null);
 update public.cotanexo_invitations i set status='revoked',updated_at=now()
 where i.status in ('pending','accepted') and
   ((i.owner_id=f.owner_id and i.recipient_id=target) or (i.owner_id=target and i.recipient_id=f.owner_id));
 delete from cotanexo_internal.cotanexo_friends where id=p_id;
 return true;
end $$;
create function public.cotanexo_remove_friend(p_id uuid) returns boolean
language sql security invoker set search_path='' as $$ select cotanexo_internal.remove_friend(p_id) $$;

-- Initial payment is optional to keep the previous RPC contracts available.
create function cotanexo_internal.send_invite(p_kind text,p_item_id text,p_email text,p_nickname text,p_paid boolean) returns text
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); target uuid; recipient text; sender text; item jsonb; n integer; title text;
  alias_name text:=nullif(btrim(p_nickname),''); friend_id uuid; member jsonb; initial_paid boolean;
begin
 if uid is null or p_kind is null or p_kind not in ('game','pool')
   or p_item_id is null or length(p_item_id) not between 1 and 200
   or p_email is null or length(btrim(p_email)) not between 3 and 320
   or (alias_name is not null and length(alias_name)>100) then return 'invalid'; end if;
 select email into sender from auth.users where id=uid and email_confirmed_at is not null and deleted_at is null;
 if sender is null then return 'invalid'; end if;
 select id,email into target,recipient from auth.users where lower(email)=lower(btrim(p_email))
   and email_confirmed_at is not null and deleted_at is null limit 1;
 if target is null then return 'not_found'; end if;
 if target=uid then return 'self'; end if;
 perform pg_advisory_xact_lock(hashtextextended(least(uid,target)::text||':'||greatest(uid,target)::text,0));
 perform 1 from public.loteria_vaults where user_id=uid for share;
 select f.id into friend_id from cotanexo_internal.cotanexo_friends f where f.status='accepted'
   and ((f.owner_id=uid and f.recipient_id=target) or (f.owner_id=target and f.recipient_id=uid));
 if friend_id is null then return 'not_friend'; end if;
 select x into item from public.loteria_vaults v
   cross join lateral jsonb_array_elements(v.snapshot->(case when p_kind='game' then 'games' else 'pools' end)) x
   where v.user_id=uid and x->>'id'=p_item_id limit 1;
 if item is null then return 'missing_item'; end if;
 insert into cotanexo_internal.invite_rate as r values(uid,date_trunc('hour',now()),1)
   on conflict(owner_id) do update set hour=excluded.hour,attempts=case when r.hour=excluded.hour then r.attempts+1 else 1 end returning attempts into n;
 if n>20 then return 'rate_limit'; end if;
 title:=case when p_kind='pool' then item->>'name' else concat(item->>'mode',' · ',item->>'contest') end;
 if nullif(btrim(title),'') is null then return 'invalid'; end if;
 if p_kind='pool' then
   select m into member from jsonb_array_elements(item->'participants') m where m->>'id'=friend_id::text;
 end if;
 initial_paid:=coalesce((member->>'contributionPaid')::boolean,p_paid,false);
 insert into public.cotanexo_invitations as i(owner_id,recipient_id,owner_email,recipient_email,kind,item_id,label,recipient_nickname,paid)
   values(uid,target,sender,recipient,p_kind,p_item_id,left(title,200),alias_name,initial_paid)
   on conflict(owner_id,recipient_id,kind,item_id) do update set status='pending',paid=excluded.paid,
     updated_at=now(),label=excluded.label,owner_email=excluded.owner_email,recipient_email=excluded.recipient_email,
     recipient_nickname=excluded.recipient_nickname
   where i.status in ('declined','revoked');
 if not found then
   if p_paid is not null or member is not null then
     update public.cotanexo_invitations set paid=initial_paid,updated_at=now()
       where owner_id=uid and recipient_id=target and kind=p_kind and item_id=p_item_id
         and status in ('pending','accepted') and paid is distinct from initial_paid;
   end if;
   return 'already';
 end if;
 return 'sent';
end $$;
create or replace function cotanexo_internal.send_invite(p_kind text,p_item_id text,p_email text,p_nickname text) returns text
language sql security invoker set search_path='' as $$
 select cotanexo_internal.send_invite(p_kind,p_item_id,p_email,p_nickname,null::boolean)
$$;
create function public.cotanexo_send_invite(p_kind text,p_item_id text,p_email text,p_nickname text,p_paid boolean) returns text
language sql security invoker set search_path='' as $$
 select cotanexo_internal.send_invite(p_kind,p_item_id,p_email,p_nickname,p_paid)
$$;

create or replace function cotanexo_internal.act_invite(p_id uuid,p_action text) returns boolean
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); i public.cotanexo_invitations; friend_id uuid;
begin
 if uid is null or p_id is null or p_action is null then return false; end if;
 select * into i from public.cotanexo_invitations where id=p_id and uid in (owner_id,recipient_id);
 if not found then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended(least(i.owner_id,i.recipient_id)::text||':'||greatest(i.owner_id,i.recipient_id)::text,0));
 perform 1 from public.loteria_vaults where user_id=i.owner_id for update;
 update public.cotanexo_invitations set
   status=case p_action when 'accept' then 'accepted' when 'decline' then 'declined' when 'revoke' then 'revoked' else status end,
   paid=case p_action when 'paid' then true when 'unpaid' then false else paid end,updated_at=now()
 where id=p_id and ((recipient_id=uid and status='pending' and p_action in ('accept','decline'))
   or (uid in (owner_id,recipient_id) and status in ('pending','accepted') and p_action='revoke')
   or (owner_id=uid and status in ('pending','accepted') and p_action in ('paid','unpaid')))
 returning * into i;
 if not found then return false; end if;
 if i.kind='pool' and p_action in ('revoke','decline','paid','unpaid') then
   select f.id into friend_id from cotanexo_internal.cotanexo_friends f where
     (f.owner_id=i.owner_id and f.recipient_id=i.recipient_id) or (f.owner_id=i.recipient_id and f.recipient_id=i.owner_id);
   if friend_id is not null then
     update public.loteria_vaults v set snapshot=cotanexo_internal.patch_pool_member(v.snapshot,friend_id::text,i.item_id,
       case p_action when 'paid' then true when 'unpaid' then false else null end),
       revision=v.revision+1,updated_at=now()
     where v.user_id=i.owner_id and v.snapshot is distinct from cotanexo_internal.patch_pool_member(v.snapshot,friend_id::text,i.item_id,
       case p_action when 'paid' then true when 'unpaid' then false else null end);
   end if;
 end if;
 return true;
end $$;

-- Reflect direct edits of the owner snapshot in the bilateral invitation state.
create function cotanexo_internal.sync_pool_memberships() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.snapshot->'pools' is not distinct from old.snapshot->'pools' then return new; end if;
 with members as (
   select i.id,
     exists(select 1 from jsonb_array_elements(old.snapshot->'pools') p
       cross join lateral jsonb_array_elements(p->'participants') m
       where p->>'id'=i.item_id and m->>'id'=f.id::text) as was_member,
     (select m from jsonb_array_elements(new.snapshot->'pools') p
       cross join lateral jsonb_array_elements(p->'participants') m
       where p->>'id'=i.item_id and m->>'id'=f.id::text limit 1) as member
   from public.cotanexo_invitations i
   join cotanexo_internal.cotanexo_friends f on
     (f.owner_id=i.owner_id and f.recipient_id=i.recipient_id) or (f.owner_id=i.recipient_id and f.recipient_id=i.owner_id)
   where i.owner_id=new.user_id and i.kind='pool' and i.status in ('pending','accepted')
 )
 update public.cotanexo_invitations i set
   status=case when m.was_member and m.member is null then 'revoked' else i.status end,
   paid=coalesce((m.member->>'contributionPaid')::boolean,i.paid),updated_at=now()
 from members m where i.id=m.id and ((m.was_member and m.member is null) or
   (m.member is not null and i.paid is distinct from (m.member->>'contributionPaid')::boolean));
 return new;
end $$;
create trigger cotanexo_sync_pool_memberships after update of snapshot on public.loteria_vaults
for each row execute function cotanexo_internal.sync_pool_memberships();

revoke all on function cotanexo_internal.patch_pool_member(jsonb,text,text,boolean),
  cotanexo_internal.remove_friend(uuid),cotanexo_internal.send_invite(text,text,text,text,boolean),
  cotanexo_internal.sync_pool_memberships(),public.cotanexo_remove_friend(uuid),
  public.cotanexo_send_invite(text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function cotanexo_internal.remove_friend(uuid),
  cotanexo_internal.send_invite(text,text,text,text,boolean),public.cotanexo_remove_friend(uuid),
  public.cotanexo_send_invite(text,text,text,text,boolean) to authenticated;
notify pgrst,'reload schema';
