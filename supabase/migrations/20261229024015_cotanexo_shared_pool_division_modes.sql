CREATE OR REPLACE FUNCTION cotanexo_internal.shared_item(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare i public.cotanexo_invitations; snap jsonb; item jsonb; games jsonb;
begin
 select * into i from public.cotanexo_invitations where id=p_id and recipient_id=auth.uid() and status='accepted';
 if not found then return null; end if;
 select snapshot into snap from public.loteria_vaults where user_id=i.owner_id;
 select x into item from jsonb_array_elements(snap->(case when i.kind='game' then 'games' else 'pools' end)) x where x->>'id'=i.item_id limit 1;
 if item is null then return null; end if;
 select coalesce(jsonb_agg(jsonb_build_object('mode',g->'mode','contest',g->'contest','numbers',g->'numbers','cost',g->'cost','date',g->'date','drawDate',g->'drawDate','extra',g->'extra')), '[]'::jsonb) into games
 from jsonb_array_elements(snap->'games') g where (i.kind='game' and g->>'id'=i.item_id) or (i.kind='pool' and g->>'poolId'=i.item_id);
 return jsonb_build_object('kind',i.kind,'label',case when i.kind='pool' then item->>'name' else i.label end,'games',games,'totalShares',case when i.kind='pool' and coalesce(item->>'contributionMode','shares') not in ('equal_split','custom_split') then item->'totalShares' else null end,'contributionMode',case when i.kind='pool' then coalesce(item->>'contributionMode','shares') else null end);
end $function$;
