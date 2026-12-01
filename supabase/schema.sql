create table if not exists kv (
  key text primary key,
  value jsonb not null,
  version integer not null default 1
);
-- Only the server (service role key) touches this table.
alter table kv enable row level security;
