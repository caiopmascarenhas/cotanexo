-- Keep the agreed equal contribution across roster changes, even when a
-- bilateral friendship/invitation RPC edits the owner's vault. No existing
-- records are rewritten by this migration. Custom amounts already persist
-- in contributionWeight; their budget is independent from expense allocation.
create function cotanexo_internal.preserve_equal_contribution(p_old jsonb,p_new jsonb)
returns jsonb language sql immutable security invoker set search_path='' as $$
 with previous as (
   select p from jsonb_array_elements(p_old->'pools') p
 ), updated as (
   select p,pi from jsonb_array_elements(p_new->'pools') with ordinality as items(p,pi)
 ), costs as materialized (
   select g->>'poolId' as id,
     sum(case when jsonb_typeof(g->'cost')='number' then round(greatest((g->>'cost')::numeric,0)*100) else 0 end) as cents
   from jsonb_array_elements(p_old->'games') g
   group by g->>'poolId'
 ), resolved as (
   select case
     when n.p->>'contributionMode' is distinct from 'equal_split' then n.p-'equalContributionCents'
     when n.p->'equalContributionCents' is not null and n.p->'equalContributionCents'<>'null'::jsonb then n.p
     when o.p is null or o.p->>'contributionMode' is distinct from 'equal_split' or o.p is not distinct from n.p then n.p
     when o.p->'equalContributionCents' is not null and o.p->'equalContributionCents'<>'null'::jsonb
       then jsonb_set(n.p,'{equalContributionCents}',o.p->'equalContributionCents')
     when coalesce(c.cents,0)>0 and jsonb_array_length(o.p->'participants')>0
       then jsonb_set(n.p,'{equalContributionCents}',to_jsonb(least(100000000000,
         round(c.cents/nullif(jsonb_array_length(o.p->'participants'),0)))))
     else n.p end as pool,n.pi
   from updated n left join previous o on o.p->>'id'=n.p->>'id'
   left join costs c on c.id=o.p->>'id'
 )
 select jsonb_set(p_new,'{pools}',coalesce((select jsonb_agg(pool order by pi) from resolved),'[]'::jsonb))
$$;

revoke all on function cotanexo_internal.preserve_equal_contribution(jsonb,jsonb) from public,anon,authenticated;
grant execute on function cotanexo_internal.preserve_equal_contribution(jsonb,jsonb) to authenticated,service_role;

create or replace function cotanexo_internal.apply_pool_allocations() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if old.snapshot->'pools' is distinct from new.snapshot->'pools' then
   new.snapshot:=cotanexo_internal.reconcile_pool_allocations(old.snapshot,new.snapshot);
   new.snapshot:=cotanexo_internal.preserve_equal_contribution(old.snapshot,new.snapshot);
 end if;
 return new;
end $$;
