-- A person's ID (JPEG-001) is given on their first event registration, once, and never changes or gets used again.
-- Accounts without a registration (owner, admins, login-only) have no ID. One transaction: paste all of it in the SQL editor.
-- The app code from before this file keeps working: it only reads the ID, and the ID may now be null.
begin;

alter table public.profiles alter column code drop default;
alter table public.profiles alter column code drop not null; -- unique stays: many nulls are fine

-- The ID may go from nothing to a number once; a number never changes.
create or replace function private.keep_code() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.code is not null and new.code is distinct from old.code then raise exception 'ids are final'; end if;
  return new;
end $$;

-- Every way to register inserts into registrations, so this is the one place that gives the ID.
create or replace function private.give_code() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.profiles set code = private.short_id('JPEG-', nextval('public.person_numbers'), 3)
    where id = new.person_id and code is null; -- the number is taken only when the person has none
  return null;
end $$;
drop trigger if exists give_code on public.registrations;
create trigger give_code after insert on public.registrations for each row execute function private.give_code();

-- Getting an ID is not a change to log: same function as before, with the code column left out of the comparison.
create or replace function private.log_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-actor';
  o jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  n jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  target text := coalesce(n, o) ->> tg_argv[0];
begin
  -- People registering themselves are not changes to log; an admin adding an event to someone is.
  if tg_op = 'INSERT' and tg_table_name = 'registrations' and actor is null then
    return null;
  end if;
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(e.key, e.value), jsonb_object_agg(e.key, n -> e.key) into o, n
      from jsonb_each(o) e where e.key <> 'code' and e.value is distinct from n -> e.key;
    if o is null then return null; end if;
  end if;
  insert into public.change_log (changed_by, what, target, old_value, new_value)
    values (actor, tg_table_name, target, o, n);
  return null;
end $$;

-- Existing data: no registration, no ID. The trigger steps aside for this one clean-up.
drop trigger keep_code on public.profiles;
update public.profiles set code = null
  where code is not null and not exists (select 1 from public.registrations where person_id = profiles.id);
create trigger keep_code before update on public.profiles for each row execute function private.keep_code();

-- The numbering restarts after the highest number still held.
select setval('public.person_numbers', coalesce((select max(substr(code, 6)::bigint) from public.profiles), 0) + 1, false);

commit;
