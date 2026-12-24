-- CiraFlix cloud sync: one row per synced thing, owned by one account.
-- Deleting is a flag (a tombstone), so other devices learn about it.

create sequence public.library_seq;

create table public.library_records (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('title', 'mark', 'progress', 'view', 'collection', 'item', 'note', 'setting')),
  key text not null check (char_length(key) between 1 and 200),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 24576),
  -- When the device made the change, never later than now.
  updated_at timestamptz not null,
  deleted boolean not null default false,
  -- Server order, which pulling follows. Device clocks play no part in it.
  seq bigint not null,
  primary key (user_id, kind, key)
);

create index library_records_pull on public.library_records (user_id, seq);

create function public.library_records_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- One writer per account at a time, so sequence numbers commit in order and a pull cannot skip one.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text, 0));
  new.seq := pg_catalog.nextval('public.library_seq');
  new.updated_at := least(new.updated_at, pg_catalog.now());
  return new;
end
$$;

create trigger library_records_stamp
  before insert or update on public.library_records
  for each row execute function public.library_records_stamp();

alter table public.library_records enable row level security;

create policy "Read your own records" on public.library_records
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Add your own records" on public.library_records
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Change your own records" on public.library_records
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- No delete policy or grant: rows go only with the account.
revoke all on public.library_records from anon, authenticated;
grant select, insert, update on public.library_records to authenticated;
revoke all on sequence public.library_seq from anon, authenticated;
grant usage on sequence public.library_seq to authenticated;

-- Writes a batch, keeping whichever side changed later. Returns the rows that
-- beat the device's version, so it can take them.
create function public.sync_push(records jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := auth.uid();
  refused jsonb;
begin
  if me is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;
  if pg_catalog.jsonb_array_length(records) > 500 then
    raise exception 'Too many records at once' using errcode = '54000';
  end if;

  with incoming as (
    select r.kind, r.key, r.data, least(pg_catalog.to_timestamp(r.at / 1000.0), pg_catalog.now()) as updated_at, r.deleted
    from pg_catalog.jsonb_to_recordset(records) as r(kind text, key text, data jsonb, at bigint, deleted boolean)
  ), saved as (
    insert into public.library_records as t (user_id, kind, key, data, updated_at, deleted)
    select me, i.kind, i.key, i.data, i.updated_at, i.deleted from incoming i
    on conflict (user_id, kind, key) do update
      set data = excluded.data, updated_at = excluded.updated_at, deleted = excluded.deleted
      where excluded.updated_at >= t.updated_at
    returning t.kind, t.key
  )
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
           'kind', t.kind, 'key', t.key, 'data', t.data, 'deleted', t.deleted,
           'at', pg_catalog.round(extract(epoch from t.updated_at) * 1000)::bigint)), '[]'::jsonb)
    into refused
  from public.library_records t
  join incoming i on i.kind = t.kind and i.key = t.key
  where t.user_id = me and not exists (select 1 from saved s where s.kind = t.kind and s.key = t.key);

  return pg_catalog.jsonb_build_object(
    'now', pg_catalog.round(extract(epoch from pg_catalog.now()) * 1000)::bigint,
    'refused', refused);
end
$$;

-- Everything that changed after a point in the server's order, oldest first.
create function public.sync_pull(after bigint) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select pg_catalog.jsonb_build_object(
    'now', pg_catalog.round(extract(epoch from pg_catalog.now()) * 1000)::bigint,
    'records', coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'kind', p.kind, 'key', p.key, 'data', p.data, 'deleted', p.deleted, 'seq', p.seq,
        'at', pg_catalog.round(extract(epoch from p.updated_at) * 1000)::bigint) order by p.seq), '[]'::jsonb))
  from (
    select * from public.library_records
    where user_id = (select auth.uid()) and seq > after
    order by seq
    limit 500
  ) p
$$;

revoke execute on function public.library_records_stamp() from public, anon, authenticated;
revoke execute on function public.sync_push(jsonb) from public, anon;
revoke execute on function public.sync_pull(bigint) from public, anon;
grant execute on function public.sync_push(jsonb) to authenticated;
grant execute on function public.sync_pull(bigint) to authenticated;

-- The dashboard's "enable RLS automatically" helper is an event trigger; nobody needs to call it over the API.
do $$
begin
  if pg_catalog.to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end
$$;
