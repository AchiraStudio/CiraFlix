-- Signed-in devices, sign-out that takes effect at once, and a storage limit per account.

-- Not exposed over the API. What has to run with more rights than the caller lives here.
create schema if not exists private;
grant usage on schema private to authenticated;

-- An access token outlives a sign-out by up to an hour; its session row does not.
create function private.session_alive() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.sessions s
    where s.id = (auth.jwt() ->> 'session_id')::uuid
      and s.user_id = auth.uid()
      and (s.not_after is null or s.not_after > pg_catalog.now())
  )
$$;

create function private.require_session() returns void
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not private.session_alive() then
    raise exception 'This session has ended. Sign in again.' using errcode = '28000';
  end if;
end
$$;

create policy "Only a live session" on public.library_records
  as restrictive for all to authenticated
  using ((select private.session_alive())) with check ((select private.session_alive()));

-- A pull under an ended session says so, instead of returning nothing.
create or replace function public.sync_pull(after bigint) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  perform private.require_session();
  return (
    select pg_catalog.jsonb_build_object(
      'now', pg_catalog.round(extract(epoch from pg_catalog.now()) * 1000)::bigint,
      'records', coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'kind', p.kind, 'key', p.key, 'data', p.data, 'deleted', p.deleted, 'seq', p.seq,
          'at', pg_catalog.round(extract(epoch from p.updated_at) * 1000)::bigint) order by p.seq), '[]'::jsonb))
    from (
      select * from public.library_records r
      where r.user_id = (select auth.uid()) and r.seq > after
      order by r.seq
      limit 500
    ) p
  );
end
$$;

-- Devices. Only the app's own name for itself and two times are given out, no addresses.
create function private.my_sessions() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_session();
  return (
    select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', s.id,
        'agent', s.user_agent,
        'created', pg_catalog.round(extract(epoch from s.created_at) * 1000)::bigint,
        -- refreshed_at is stored in UTC without saying so.
        'active', pg_catalog.round(extract(epoch from coalesce(s.refreshed_at at time zone 'utc', s.created_at)) * 1000)::bigint,
        'current', s.id = (auth.jwt() ->> 'session_id')::uuid
      ) order by coalesce(s.refreshed_at at time zone 'utc', s.created_at) desc), '[]'::jsonb)
    from auth.sessions s
    where s.user_id = auth.uid() and (s.not_after is null or s.not_after > pg_catalog.now())
  );
end
$$;

create function private.end_session(target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_session();
  -- Its refresh tokens go with it.
  delete from auth.sessions s where s.id = target and s.user_id = auth.uid();
end
$$;

create function public.my_sessions() returns jsonb
language sql stable security invoker set search_path = '' as 'select private.my_sessions()';

create function public.end_session(target uuid) returns void
language sql security invoker set search_path = '' as 'select private.end_session(target)';

revoke execute on all functions in schema private from public, anon;
grant execute on function private.session_alive(), private.require_session(), private.my_sessions(), private.end_session(uuid) to authenticated;
revoke execute on function public.my_sessions(), public.end_session(uuid) from public, anon;
grant execute on function public.my_sessions(), public.end_session(uuid) to authenticated;

-- Storage limit. Counted as rows are written, so checking it costs the same however full the account is.
create table private.library_usage (
  user_id uuid primary key references auth.users (id) on delete cascade,
  records integer not null,
  bytes bigint not null
);
alter table private.library_usage enable row level security;

insert into private.library_usage (user_id, records, bytes)
select user_id, count(*), sum(octet_length(key) + pg_column_size(data)) from public.library_records group by user_id;

create function private.library_records_count() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  grown bigint := pg_catalog.octet_length(new.key) + pg_catalog.pg_column_size(new.data);
  total private.library_usage;
begin
  if tg_op = 'UPDATE' then
    grown := grown - pg_catalog.octet_length(old.key) - pg_catalog.pg_column_size(old.data);
  end if;

  insert into private.library_usage as u (user_id, records, bytes)
  values (new.user_id, 1, grown)
  on conflict (user_id) do update
    set records = u.records + (tg_op = 'INSERT')::integer, bytes = u.bytes + grown
  returning * into total;

  -- A full account can still change and delete what it has.
  if (tg_op = 'INSERT' and total.records > 100000) or (grown > 0 and total.bytes > 26214400) then
    raise exception 'This account''s storage is full.' using errcode = '54000';
  end if;
  return null;
end
$$;

revoke execute on function private.library_records_count() from public, anon, authenticated;

create trigger library_records_count
  after insert or update on public.library_records
  for each row execute function private.library_records_count();
