-- Regression check on fabricated snapshots only; no production rows are touched.
do $$
declare
  previous jsonb:='{"version":1,"pools":[{"id":"p","totalShares":2,"contributionMode":"equal_split","participants":[{"id":"a","shares":1,"contributionPaid":true},{"id":"b","shares":1,"contributionPaid":false}],"transactions":[{"id":"transaction","amountCents":300}]}],"games":[{"id":"open","poolId":"p","mode":"megasena","contest":1,"poolAllocation":{"totalShares":2,"participants":[]}},{"id":"drawn","poolId":"p","mode":"megasena","contest":2},{"id":"manual","poolId":"p","mode":"megasena","contest":3,"manual":{"status":"lost","prize":0}},{"id":"invalid","poolId":"p","mode":"megasena","contest":4,"poolAllocation":{"totalShares":2,"participants":[]}}],"draws":[{"mode":"megasena","contest":2,"numbers":[1,2,3,4,5,6]},{"mode":"megasena","contest":4,"numbers":[1,2,3,4,5,5]}]}'::jsonb;
  edited jsonb:=jsonb_set(previous,'{pools,0,participants}',jsonb_build_array(previous#>'{pools,0,participants,1}'));
  paid jsonb:=jsonb_set(previous,'{pools,0,participants,1,contributionPaid}','true'::jsonb);
  result jsonb;
begin
  result:=cotanexo_internal.reconcile_pool_allocations(previous,edited);
  assert result#>'{games,0,poolAllocation}' is null,'open game must use current roster';
  assert result#>'{games,1,poolAllocation,participants}'=previous#>'{pools,0,participants}','drawn game must retain roster';
  assert result#>'{games,2,poolAllocation,participants}'=previous#>'{pools,0,participants}','manual result must retain roster';
  assert result#>'{games,3,poolAllocation}' is null,'invalid draw is not a completed game';
  assert result#>'{pools,0,totalShares}'='1'::jsonb,'equal-share count must be recalculated';
  assert result#>'{pools,0,transactions}'=previous#>'{pools,0,transactions}','existing payments must be retained';
  assert cotanexo_internal.reconcile_pool_allocations(previous,paid)=paid,'payment-only change must not recalculate';
end $$;
