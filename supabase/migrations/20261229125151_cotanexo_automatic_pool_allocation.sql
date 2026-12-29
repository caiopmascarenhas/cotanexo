-- Keep allocation live for undrawn games; freeze the last agreed roster
-- for completed games. Apply the rule to all writers, including friend removal,
-- invitation RPCs and clients that still have an older PWA cached.
-- Pure snapshot transformation: no reads of other users or privileged tables.
create function cotanexo_internal.reconcile_pool_allocations(p_old jsonb,p_new jsonb)
returns jsonb language sql immutable security invoker set search_path='' as $$
 with old_pools as (
   select p from jsonb_array_elements(p_old->'pools') p
 ), new_pools as (
   select p,pi from jsonb_array_elements(p_new->'pools') with ordinality as pools(p,pi)
 ), changed as materialized (
   select o.p as old_pool,n.p as new_pool,n.p->>'id' as id
   from old_pools o join new_pools n on o.p->>'id'=n.p->>'id'
   where jsonb_build_array(
     coalesce(o.p->>'contributionMode','shares'),
     case when coalesce(o.p->>'contributionMode','shares') not in ('equal_split','custom_split') then o.p->'totalShares' end,
     (select jsonb_agg(jsonb_build_array(m->'id',m->'shares',m->'contributionWeight') order by mi)
      from jsonb_array_elements(o.p->'participants') with ordinality as members(m,mi))
   ) is distinct from jsonb_build_array(
     coalesce(n.p->>'contributionMode','shares'),
     case when coalesce(n.p->>'contributionMode','shares') not in ('equal_split','custom_split') then n.p->'totalShares' end,
     (select jsonb_agg(jsonb_build_array(m->'id',m->'shares',m->'contributionWeight') order by mi)
      from jsonb_array_elements(n.p->'participants') with ordinality as members(m,mi))
   )
 ), previous_games as materialized (
   select g from jsonb_array_elements(p_old->'games') g
 ), all_draws as (
   select d from jsonb_array_elements(p_old->'draws') d
   union all
   select d from jsonb_array_elements(p_new->'draws') d
 ), rules(mode,expected,first_number,last_number,allow_repeat) as (
   values ('megasena',6,1,60,false),('lotofacil',15,1,25,false),('quina',5,1,80,false),
          ('lotomania',20,0,99,false),('timemania',7,1,80,false),('duplasena',6,1,50,false),
          ('diadesorte',7,1,31,false),('supersete',7,0,9,true),('maismilionaria',6,1,50,false),
          ('federal',null,0,99999,true),('loteca',null,1,3,true)
 ), valid_draws as materialized (
   select distinct r.mode,d->>'contest' as contest
   from all_draws join rules r on r.mode=case when d->>'mode'='megadavirada' then 'megasena' else d->>'mode' end
   where jsonb_typeof(d->'numbers')='array' and
    case when jsonb_typeof(d->'numbers')='array' then
     case when r.expected is null then jsonb_array_length(d->'numbers')>0
     else jsonb_array_length(d->'numbers')=r.expected and
       not exists (select 1 from jsonb_array_elements(d->'numbers') num
         where jsonb_typeof(num)<>'number' or num<to_jsonb(r.first_number) or num>to_jsonb(r.last_number)
         or num::text !~ '^-?[0-9]+$') and
       (r.allow_repeat or (select count(distinct num) from jsonb_array_elements(d->'numbers') num)=r.expected)
     end else false end
 ), games as (
   select case when c.id is null or og.g is null then items.g
     when jsonb_typeof(items.g->'manual')='object' or jsonb_typeof(og.g->'manual')='object'
       or nullif(items.g->>'claimedAt','') is not null or nullif(og.g->>'claimedAt','') is not null
       or d.contest is not null
     then jsonb_set(items.g,'{poolAllocation}',coalesce(nullif(og.g->'poolAllocation','null'::jsonb),
       jsonb_strip_nulls(jsonb_build_object('totalShares',c.old_pool->'totalShares',
         'participants',c.old_pool->'participants','contributionMode',c.old_pool->'contributionMode'))))
     else items.g-'poolAllocation' end as game,gi
   from jsonb_array_elements(p_new->'games') with ordinality as items(g,gi)
   left join changed c on c.id=items.g->>'poolId'
   left join previous_games og on og.g->>'id'=items.g->>'id' and og.g->>'poolId'=items.g->>'poolId'
     and og.g->>'contest'=items.g->>'contest' and
     (case when og.g->>'mode'='megadavirada' then 'megasena' else og.g->>'mode' end)=
     (case when items.g->>'mode'='megadavirada' then 'megasena' else items.g->>'mode' end)
   left join valid_draws d on d.mode=case when items.g->>'mode'='megadavirada' then 'megasena' else items.g->>'mode' end
     and d.contest=items.g->>'contest'
 )
 select case when not exists(select 1 from changed) then p_new else
   jsonb_set(jsonb_set(p_new,'{games}',coalesce((select jsonb_agg(game order by gi) from games),'[]'::jsonb)),
     '{pools}',coalesce((select jsonb_agg(case
       when c.id is not null and n.p->>'contributionMode' in ('equal_split','custom_split')
       then jsonb_set(n.p,'{totalShares}',to_jsonb(greatest(1,jsonb_array_length(n.p->'participants'))))
       else n.p end order by n.pi)
       from new_pools n left join changed c on c.id=n.p->>'id'),'[]'::jsonb))
 end
$$;

create function cotanexo_internal.apply_pool_allocations() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if old.snapshot->'pools' is distinct from new.snapshot->'pools' then
   new.snapshot:=cotanexo_internal.reconcile_pool_allocations(old.snapshot,new.snapshot);
 end if;
 return new;
end $$;

revoke all on function cotanexo_internal.reconcile_pool_allocations(jsonb,jsonb),
 cotanexo_internal.apply_pool_allocations() from public,anon,authenticated;
-- The trigger is SECURITY INVOKER, so the pure JSON helper must be callable
-- by the authenticated owner updating their own vault. The schema is private.
grant execute on function cotanexo_internal.reconcile_pool_allocations(jsonb,jsonb) to authenticated,service_role;

create trigger cotanexo_apply_pool_allocations before update of snapshot on public.loteria_vaults
for each row execute function cotanexo_internal.apply_pool_allocations();
