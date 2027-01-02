-- The admin People list and the export show only people who registered for at least one event.
-- Test-email and admin-only accounts no longer appear. Safe to run more than once.
begin;

create or replace function public.people(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  with found as (
    select x from public.profiles x
    where x.role <> 'super_admin'
      and exists (select 1 from public.registrations where person_id = x.id)
      and strpos(lower(concat_ws(' ', x.code, x.name, x.enrollment, x.email, x.phone)), lower(coalesce(p ->> 'search', ''))) > 0
      and (p ->> 'event' is null or exists (select 1 from public.registrations where person_id = x.id and event_id = p ->> 'event'))
      and (p -> 'withoutTeam' is null or (
        exists (select 1 from public.registrations where person_id = x.id and event_id = 'treasure_hunt')
        and not exists (select 1 from public.team_members where person_id = x.id)))
  ), page as (
    select x from found order by (x).created_at, (x).id limit (p ->> 'size')::integer offset coalesce((p ->> 'offset')::integer, 0)
  )
  select jsonb_build_object('total', (select count(*) from found),
    'rows', (select coalesce(jsonb_agg(private.person_json(x) order by (x).created_at, (x).id), '[]') from page))
$$;

commit;
