create schema if not exists cotanexo_internal;
revoke all on schema cotanexo_internal from public;
grant usage on schema cotanexo_internal to authenticated;
create table public.cotanexo_invitations (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 recipient_id uuid not null references auth.users(id) on delete cascade,
 owner_email text not null, recipient_email text not null,
 kind text not null check(kind in ('game','pool')),
 item_id text not null, label text not null,
 status text not null default 'pending' check(status in ('pending','accepted','declined','revoked')),
 paid boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(owner_id <> recipient_id),
 unique(owner_id,recipient_id,kind,item_id)
);
create index cotanexo_invites_recipient_idx on public.cotanexo_invitations(recipient_id);
alter table public.cotanexo_invitations enable row level security;
revoke all on public.cotanexo_invitations from public,anon,authenticated;
grant select on public.cotanexo_invitations to authenticated;
create policy invite_parties on public.cotanexo_invitations for select to authenticated using ((select auth.uid()) in (owner_id,recipient_id));
create table cotanexo_internal.invite_rate (
 owner_id uuid primary key references auth.users(id) on delete cascade, hour timestamptz not null, attempts integer not null
);
revoke all on cotanexo_internal.invite_rate from public,anon,authenticated;
create function cotanexo_internal.send_invite(p_kind text,p_item_id text,p_email text) returns text
language plpgsql security definer set search_path='' as $$
declare uid uuid := auth.uid(); target uuid; recipient text; sender text; item jsonb; n integer; title text;
begin
 if uid is null or p_kind not in ('game','pool') or length(p_item_id)>200 or length(p_email)>320 then return 'invalid'; end if;
 select x into item from public.loteria_vaults v cross join lateral jsonb_array_elements(v.snapshot->(case when p_kind='game' then 'games' else 'pools' end)) x where v.user_id=uid and x->>'id'=p_item_id limit 1;
 if item is null then return 'missing_item'; end if;
 insert into cotanexo_internal.invite_rate as r values(uid,date_trunc('hour',now()),1)
 on conflict(owner_id) do update set hour=excluded.hour,attempts=case when r.hour=excluded.hour then r.attempts+1 else 1 end returning attempts into n;
 if n>20 then return 'rate_limit'; end if;
 select id,email into target,recipient from auth.users where lower(email)=lower(trim(p_email)) and email_confirmed_at is not null and deleted_at is null limit 1;
 if target is null then return 'not_found'; end if;
 if target=uid then return 'self'; end if;
 select email into sender from auth.users where id=uid and email_confirmed_at is not null;
 if sender is null then return 'invalid'; end if;
 title := case when p_kind='pool' then item->>'name' else concat(item->>'mode',' · ',item->>'contest') end;
 insert into public.cotanexo_invitations as i(owner_id,recipient_id,owner_email,recipient_email,kind,item_id,label)
 values(uid,target,sender,recipient,p_kind,p_item_id,left(title,200))
 on conflict(owner_id,recipient_id,kind,item_id) do update set status='pending',paid=false,updated_at=now(),label=excluded.label
 where i.status in ('declined','revoked');
 if not found then return 'already'; end if;
 return 'sent';
end $$;
create function cotanexo_internal.act_invite(p_id uuid,p_action text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then return false; end if;
 update public.cotanexo_invitations set
 status=case p_action when 'accept' then 'accepted' when 'decline' then 'declined' when 'revoke' then 'revoked' else status end,
 paid=case p_action when 'paid' then true when 'unpaid' then false else paid end, updated_at=now()
 where id=p_id and ((recipient_id=auth.uid() and status='pending' and p_action in ('accept','decline'))
 or (owner_id=auth.uid() and status in ('pending','accepted') and p_action in ('revoke','paid','unpaid')));
 return found;
end $$;
create function cotanexo_internal.shared_item(p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare i public.cotanexo_invitations; snap jsonb; item jsonb; games jsonb;
begin
 select * into i from public.cotanexo_invitations where id=p_id and recipient_id=auth.uid() and status='accepted';
 if not found then return null; end if;
 select snapshot into snap from public.loteria_vaults where user_id=i.owner_id;
 select x into item from jsonb_array_elements(snap->(case when i.kind='game' then 'games' else 'pools' end)) x where x->>'id'=i.item_id limit 1;
 if item is null then return null; end if;
 select coalesce(jsonb_agg(jsonb_build_object('mode',g->'mode','contest',g->'contest','numbers',g->'numbers','cost',g->'cost','date',g->'date','drawDate',g->'drawDate','extra',g->'extra')), '[]'::jsonb) into games
 from jsonb_array_elements(snap->'games') g where (i.kind='game' and g->>'id'=i.item_id) or (i.kind='pool' and g->>'poolId'=i.item_id);
 return jsonb_build_object('kind',i.kind,'label',case when i.kind='pool' then item->>'name' else i.label end,'games',games,'totalShares',case when i.kind='pool' then item->'totalShares' else null end);
end $$;
create function public.cotanexo_send_invite(p_kind text,p_item_id text,p_email text) returns text language sql security invoker set search_path='' as $$ select cotanexo_internal.send_invite(p_kind,p_item_id,p_email) $$;
create function public.cotanexo_act_invite(p_id uuid,p_action text) returns boolean language sql security invoker set search_path='' as $$ select cotanexo_internal.act_invite(p_id,p_action) $$;
create function public.cotanexo_shared_item(p_id uuid) returns jsonb language sql security invoker set search_path='' as $$ select cotanexo_internal.shared_item(p_id) $$;
revoke all on all functions in schema cotanexo_internal from public,anon,authenticated;
grant execute on all functions in schema cotanexo_internal to authenticated;
revoke all on function public.cotanexo_send_invite(text,text,text),public.cotanexo_act_invite(uuid,text),public.cotanexo_shared_item(uuid) from public,anon,authenticated;
grant execute on function public.cotanexo_send_invite(text,text,text),public.cotanexo_act_invite(uuid,text),public.cotanexo_shared_item(uuid) to authenticated;
