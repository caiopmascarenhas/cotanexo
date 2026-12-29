-- Allow trusted server maintenance writes to invoke the pure snapshot helper.
-- This grants namespace usage, not access to private tables.
grant usage on schema cotanexo_internal to service_role;
