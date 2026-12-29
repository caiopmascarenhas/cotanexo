-- Synthetic regression case: 6 x R$120, then 7 x R$120.
do $$
declare
  original jsonb;
  expanded jsonb;
  result jsonb;
  removed jsonb;
begin
  original:=jsonb_build_object('version',1,'games',jsonb_build_array(jsonb_build_object('id','game','poolId','pool','mode','megasena','contest',1,'cost',720)),
    'draws','[]'::jsonb,'pools',jsonb_build_array(jsonb_build_object('id','pool','contributionMode','equal_split','totalShares',6,
    'participants',(select jsonb_agg(jsonb_build_object('id',i::text,'name','Person '||i,'shares',1,'contributionPaid',true) order by i) from generate_series(1,6) i),
    'transactions',jsonb_build_array(jsonb_build_object('id','payment','amountCents',12000)))));
  expanded:=jsonb_set(jsonb_set(original,'{pools,0,participants}',(original#>'{pools,0,participants}')||jsonb_build_array(jsonb_build_object('id','7','name','New','shares',1,'contributionPaid',false))),'{pools,0,totalShares}','7'::jsonb);
  result:=cotanexo_internal.preserve_equal_contribution(original,cotanexo_internal.reconcile_pool_allocations(original,expanded));
  assert result#>'{pools,0,equalContributionCents}'='12000'::jsonb,'agreed amount must stay R$120';
  assert (result#>>'{pools,0,equalContributionCents}')::int*jsonb_array_length(result#>'{pools,0,participants}')=84000,'expected funding must be R$840';
  assert result#>'{games,0,cost}'='720'::jsonb,'ticket cost must remain R$720';
  assert result#>'{pools,0,transactions}'=original#>'{pools,0,transactions}','recorded payment must remain unchanged';
  removed:=jsonb_set(result,'{pools,0,participants}',original#>'{pools,0,participants}');
  removed:=jsonb_set(removed,'{pools,0}',(removed#>'{pools,0}')-'equalContributionCents');
  assert cotanexo_internal.preserve_equal_contribution(result,removed)#>'{pools,0,equalContributionCents}'='12000'::jsonb,'server-side removal must not rediscover a different amount';
end $$;
