-- Shows "Password set" or "Not set" next to admins and in the People list.
-- The site writes a row when someone successfully chooses a password (first time or reset), into a new small table.
-- Nobody is marked before this runs: the past cannot be known truthfully, so people who already chose a password
-- show "Not set" until their next set or reset. Safe to run by hand in the SQL editor; the site works before and after.
begin;

create table public.password_sets (
  person_id uuid primary key references public.profiles (id) on delete cascade,
  set_at timestamptz not null default now()
);
alter table public.password_sets enable row level security;
revoke all on public.password_sets from public, anon, authenticated;
grant select on public.password_sets to service_role;

-- Called by the server after a password was saved. Writes only this table.
create function public.password_mark(p jsonb) returns jsonb language sql security definer set search_path = '' as $$
  insert into public.password_sets (person_id) values ((p ->> 'person')::uuid)
  on conflict (person_id) do update set set_at = now() returning 'null'::jsonb
$$;
revoke all on function public.password_mark(jsonb) from public, anon, authenticated;
grant execute on function public.password_mark(jsonb) to service_role;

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
    'rows', (select coalesce(jsonb_agg(private.person_json(x) || jsonb_build_object('passwordSet', exists (select 1 from public.password_sets where person_id = (x).id)) order by (x).created_at, (x).id), '[]') from page))
$$;

create or replace function public.owner_settings(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('siteOpen', site_open, 'upiId', upi_id, 'payeeName', payee_name,
    'events', (select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'open', open) order by id) from public.events),
    'prices', jsonb_build_object('allThreePrice', all_three_price, 'clubFee', club_fee,
      'events', (select jsonb_agg(jsonb_build_object('id', id, 'price', price) order by id) from public.events)),
    'admins', (select coalesce(jsonb_agg(jsonb_build_object('personId', id, 'name', name, 'email', email, 'passwordSet', exists (select 1 from public.password_sets where person_id = public.profiles.id)) order by name), '[]')
      from public.profiles where role = 'admin'),
    'qrSlots', (select jsonb_agg(jsonb_build_object('amount', coalesce(t, q.amount), 'path', q.image_path,
        'inUse', t is not null and (q.upi_id is null or q.upi_id = s.upi_id)) order by t is null, coalesce(t, q.amount))
      from private.totals() t full join public.qr_images q on q.amount = t))
  from public.settings s
$$;

commit;
