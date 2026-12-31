-- What the server actions run. Each function takes one jsonb and only the secret key (service_role) may call it.
-- Errors are the codes of backend/types.ts, with the form field as detail.
-- Every update and delete has a WHERE, because Supabase refuses them without one.

-- Tables

-- An admin added by name and email has no student details.
alter table public.profiles alter enrollment drop not null, alter phone drop not null,
  alter branch drop not null, alter year drop not null;
alter table public.profiles add constraint participants_are_complete
  check (role <> 'user' or num_nonnulls(enrollment, phone, branch, year) in (0, 4)); -- none: only a login so far, sent by an admin

alter table public.emails drop constraint emails_kind_check,
  add check (kind in ('login', 'forgot_password', 'test'));

alter table public.payments add discount integer not null default 0; -- event prices then, minus the amount

alter table public.quotes
  add type text not null default 'single',
  add prices jsonb not null default '{}', -- event prices when the quote was made
  add submitted_at timestamptz;

alter table public.emails add claimed_at timestamptz;
alter table public.settings add last_backup_at timestamptz;
alter table public.teams alter join_code set default upper(substr(md5(gen_random_uuid()::text), 1, 6));

-- Short IDs: JPEG-001 for people, TEAM-01 for teams. More digits when the numbers grow. A sequence never gives a number twice.
create sequence public.person_numbers;
create sequence public.team_numbers;
grant usage on sequence public.person_numbers, public.team_numbers to service_role;
create function private.short_id(prefix text, n bigint, width integer) returns text language sql immutable set search_path = '' as
  $$ select prefix || lpad(n::text, greatest(width, length(n::text)), '0') $$;
alter table public.profiles add code text not null unique default private.short_id('JPEG-', nextval('public.person_numbers'), 3);
alter table public.teams add code text not null unique default private.short_id('TEAM-', nextval('public.team_numbers'), 2);
create function private.keep_code() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.code is distinct from old.code then raise exception 'ids are final'; end if;
  return new;
end $$;
create trigger keep_code before update on public.profiles for each row execute function private.keep_code();
create trigger keep_code before update on public.teams for each row execute function private.keep_code();

create table public.sessions (
  token_hash text primary key,
  person_id uuid not null references public.profiles (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '14 days'
);
create index on public.sessions (person_id);

create table public.attempts (
  key text primary key,
  count integer not null,
  since timestamptz not null
);

-- Files that belong to nothing yet, or no longer. The hourly job removes those older than 24 hours.
create table public.uploads (
  path text primary key,
  bucket text not null,
  person_id uuid,
  created_at timestamptz not null default now()
);

alter table public.sessions enable row level security;
alter table public.attempts enable row level security;
alter table public.uploads enable row level security;
revoke all on public.sessions, public.attempts, public.uploads from anon, authenticated, service_role;
grant select, insert, update, delete on public.sessions, public.attempts, public.uploads to service_role;

-- Helpers

create function private.actor() returns uuid language sql stable set search_path = '' as
  $$ select (nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-actor')::uuid $$;

create function private.same_number(enrollment text) returns text language sql immutable set search_path = '' as
  $$ select case when enrollment ~ '^.{6}O.{4}$' then overlay(enrollment placing '0' from 7) else enrollment end $$;

create function private.list(p jsonb) returns text[] language sql immutable set search_path = '' as
  $$ select coalesce(array_agg(distinct x order by x), '{}') from jsonb_array_elements_text(p) x $$;

create function private.plain_sum(ids text[]) returns integer language sql stable set search_path = '' as
  $$ select coalesce(sum(price), 0)::integer from public.events where id = any (ids) $$;

-- The three first events together have their own price. Any later event is added at its full price.
create function private.price(ids text[]) returns integer language sql stable set search_path = '' as $$
  select case when ids @> '{treasure_hunt,rps,jpeg}' then
    (select all_three_price from public.settings)
      + private.plain_sum(array(select unnest(ids) except select unnest('{treasure_hunt,rps,jpeg}'::text[])))
  else private.plain_sum(ids) end
$$;

-- Every total that is possible today.
create function private.totals() returns setof integer language sql stable set search_path = '' as $$
  with e as (select id, row_number() over (order by id) - 1 as n from public.events),
    picks as (select b from generate_series(1, (1 << (select count(*) from e)::integer) - 1) b)
  select distinct private.price(array(select id from e where b & (1 << n::integer) <> 0)) from picks
$$;

-- Someone inside their 30 minutes holds a seat, so nobody pays for a seat that is gone.
create function private.seats_left(event text, except_email text) returns integer language sql stable set search_path = '' as $$
  select case when e.seat_limit is not null then greatest(0, e.seat_limit
    - (select count(*) from public.registrations r where r.event_id = e.id)
    - (select count(distinct q.form ->> 'email') from public.quotes q
       where q.submitted_at is null and q.expires_at > now() and e.id = any (q.event_ids)
         and q.form ->> 'email' is distinct from except_email))::integer end
  from public.events e where e.id = event
$$;

create function private.require_seats(ids text[], email text) returns void language plpgsql set search_path = '' as $$
begin
  perform 1 from public.events where id = any (ids) and seat_limit is not null order by id for update;
  if exists (select 1 from unnest(ids) id where private.seats_left(id, email) = 0) then
    raise exception 'seats_full';
  end if;
end $$;

create function private.is_open(ids text[]) returns boolean language sql stable set search_path = '' as $$
  select (select site_open from public.settings) and not exists (select 1 from public.events where id = any (ids) and not open)
$$;

create function private.event_json(e public.events) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'name', e.name, 'type', e.type, 'price', e.price, 'minTeam', e.min_team,
    'maxTeam', e.max_team, 'day', e.day, 'startTime', to_char(e.start_time, 'HH24:MI'), 'description', e.description,
    'rules', e.rules, 'schedule', e.schedule, 'prizes', e.prizes, 'open', e.open, 'seatsLeft', private.seats_left(e.id, null))
$$;

create function private.team_json(team uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'code', t.code, 'joinCode', t.join_code,
    'members', jsonb_agg(jsonb_build_object('id', p.id, 'code', p.code, 'name', p.name, 'leader', p.id = t.leader_id) order by m.joined_at, p.id),
    'incomplete', count(*) < (select min_team from public.events where id = t.event_id))
  from public.teams t join public.team_members m on m.team_id = t.id join public.profiles p on p.id = m.person_id
  where t.id = team group by t.id
$$;

-- What admins see of a person: no amounts and no prices.
create function private.person_json(p public.profiles) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'code', p.code, 'name', p.name, 'enrollment', coalesce(p.enrollment, ''), 'email', p.email,
    'phone', coalesce(p.phone, ''), 'branch', coalesce(p.branch, ''), 'year', coalesce(p.year, 0),
    'isAdmin', p.role = 'admin',
    'checkEnrollment', coalesce(p.enrollment !~ '^[A-Z]{4}[0-9]{2}[A-Z0-9][0-9]{4}$', false),
    'eventIds', (select coalesce(jsonb_agg(event_id order by event_id), '[]') from public.registrations where person_id = p.id),
    'registeredAt', p.created_at,
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'paidAt', paid_at, 'late', late,
      'hasImage', image_path is not null) order by paid_at), '[]') from public.payments where person_id = p.id),
    'loginEmail', (select jsonb_build_object('status', status, 'attempts', attempts, 'sentAt', sent_at)
      from public.emails where person_id = p.id and kind = 'login' order by created_at desc limit 1))
$$;

-- Winners of one event. Teams show their members' names.
create function private.winners(event text, with_ids boolean) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('place', r.place,
    'names', case when r.person_id is not null then (select jsonb_build_array(name) from public.profiles where id = r.person_id)
      else (select jsonb_agg(p.name order by m.joined_at, p.id) from public.team_members m join public.profiles p on p.id = m.person_id
        where m.team_id = r.team_id) end)
    || case when with_ids then jsonb_build_object('personId', r.person_id, 'teamId', r.team_id) else '{}' end order by r.place, r.id), '[]')
  from public.results r where r.event_id = event
$$;

-- The place of a person in a published result, alone or with their team.
create function private.place(person uuid, event text) returns smallint language sql stable set search_path = '' as $$
  select min(r.place) from public.results r join public.events e on e.id = r.event_id and e.results_published
  where r.event_id = event and (r.person_id = person or r.team_id = (select team_id from public.team_members where person_id = person))
$$;

create function private.announcement_json(a public.announcements) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'title', a.title, 'body', a.body, 'published', a.published,
    'createdAt', a.created_at, 'editedAt', a.edited_at)
$$;
create function private.announcements(drafts boolean) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(private.announcement_json(a) order by a.created_at desc), '[]')
  from public.announcements a where a.published or drafts
$$;
create function private.faq() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('question', question, 'answer', answer) order by position), '[]') from public.faq
$$;
create function private.site_json() returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('venue', venue, 'contact', jsonb_build_object('name', contact_name, 'phone', contact_phone),
    'tagline', tagline, 'about', about, 'privacyNote', privacy_note, 'eventDate', event_date, 'schedule', schedule, 'prizes', prizes,
    'previewTitle', preview_title, 'previewDescription', preview_description, 'previewImage', preview_image) from public.settings
$$;

create function private.queue_login_email(person uuid) returns uuid language sql set search_path = '' as $$
  insert into public.emails as e (person_id, kind) values (person, 'login')
  on conflict (person_id) where kind = 'login' and status <> 'sent'
    do update set status = case e.status when 'sending' then 'sending' else 'waiting' end, attempts = 0
  returning id
$$;

-- Limits and sessions

create function public.hit(p jsonb) returns jsonb language sql set search_path = '' as $$
  insert into public.attempts as a (key, count, since) values (p ->> 'key', 1, now())
  on conflict (key) do update set
    count = case when a.since < now() - make_interval(mins => (p ->> 'minutes')::integer) then 1 else a.count + 1 end,
    since = case when a.since < now() - make_interval(mins => (p ->> 'minutes')::integer) then now() else a.since end
  returning to_jsonb(count <= (p ->> 'max')::integer)
$$;

create function public.session_start(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
begin
  if (p ->> 'fresh')::boolean then
    delete from public.sessions where person_id = (p ->> 'person')::uuid;
  end if;
  insert into public.sessions (token_hash, person_id)
    select p ->> 'hash', id from public.profiles where id = (p ->> 'person')::uuid;
  return (select to_jsonb(role) from public.profiles where id = (p ->> 'person')::uuid);
end $$;

create function public.session_person(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', x.id, 'role', x.role)
  from public.sessions s join public.profiles x on x.id = s.person_id
  where s.token_hash = p ->> 'hash' and s.expires_at > now()
$$;

create function public.session_end(p jsonb) returns jsonb language sql set search_path = '' as
  $$ delete from public.sessions where token_hash = p ->> 'hash' returning 'null'::jsonb $$;

-- Registration and upgrade

create function public.landing(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select private.site_json() || jsonb_build_object('siteOpen', site_open, 'allThreePrice', all_three_price,
    'events', (select jsonb_agg(private.event_json(e) order by e.day, e.start_time, e.name) from public.events e),
    'results', (select coalesce(jsonb_agg(jsonb_build_object('eventId', e.id, 'eventName', e.name,
        'winners', private.winners(e.id, false)) order by e.day, e.start_time, e.name), '[]')
      from public.events e where e.results_published and exists (select 1 from public.results where event_id = e.id)),
    'galleryOn', gallery_published and exists (select 1 from public.photos where show),
    'announcements', private.announcements(false), 'faq', private.faq())
  from public.settings
$$;

create function public.quote_start(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare
  ids text[] := private.list(p -> 'events');
  who uuid := p ->> 'person';
  f jsonb := p -> 'form';
  s public.settings;
  q public.quotes;
begin
  if cardinality(ids) = 0 or (select count(*) from public.events where id = any (ids)) <> cardinality(ids) then
    raise exception 'invalid' using detail = 'eventIds';
  end if;
  if who is null then
    if exists (select 1 from public.profiles where email = f ->> 'email' and (role <> 'user' or enrollment is not null)) then
      raise exception 'known_email' using detail = 'email';
    elsif exists (select 1 from public.profiles where private.same_number(enrollment) = private.same_number(f ->> 'enrollment')) then
      raise exception 'known_enrollment' using detail = 'enrollment';
    end if;
  else
    select jsonb_build_object('email', email) into f from public.profiles where id = who and enrollment is not null;
    if f is null or exists (select 1 from public.registrations where person_id = who and event_id = any (ids)) then
      raise exception 'invalid' using detail = 'eventIds';
    end if;
  end if;
  if not private.is_open(ids) then raise exception 'closed'; end if;
  -- shortcut: one count for everyone; the address limits keep one person far below it, so only a flood reaches it.
  if (select count(*) from public.quotes where submitted_at is null and expires_at > now()) >= 1000 then raise exception 'limited'; end if;
  perform private.require_seats(ids, f ->> 'email');

  select * into s from public.settings;
  insert into public.quotes (person_id, form, event_ids, amount, image_path, prices, type) values (
    who, f, ids,
    case when who is null then private.price(ids) else private.plain_sum(ids) end,
    gen_random_uuid(),
    (select jsonb_object_agg(id, price) from public.events where id = any (ids)),
    case when who is not null then 'upgrade' when ids @> '{treasure_hunt,rps,jpeg}' then 'all'
         when cardinality(ids) = 1 then 'single' else 'two_events' end)
  returning * into q;
  insert into public.uploads (path, bucket, person_id) values (q.image_path, 'screenshots', who);
  return jsonb_build_object('quoteId', q.id, 'amount', q.amount, 'expiresAt', q.expires_at, 'path', q.image_path,
    'upiId', s.upi_id, 'payeeName', s.payee_name,
    'qrPath', (select image_path from public.qr_images where amount = q.amount and upi_id = s.upi_id));
end $$;

-- True when the entry is late: inside its 30 minutes, but the price changed or registration closed.
create function private.quote_is_late(q public.quotes) returns boolean language plpgsql set search_path = '' as $$
declare
  same boolean := private.is_open(q.event_ids) and q.amount =
    case when q.person_id is null then private.price(q.event_ids) else private.plain_sum(q.event_ids) end;
begin
  if now() <= q.expires_at then return not same; end if;
  if not same then raise exception 'quote_expired'; end if;
  perform private.require_seats(q.event_ids, q.form ->> 'email');
  return false;
end $$;

-- Looked up before the image is checked and the login is made.
create function public.quote_get(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare q public.quotes;
begin
  select * into q from public.quotes where id = (p ->> 'id')::uuid and person_id is not distinct from (p ->> 'person')::uuid;
  if not found then raise exception 'quote_expired'; end if;
  if q.submitted_at is null then perform private.quote_is_late(q); end if;
  return jsonb_build_object('path', q.image_path, 'email', q.form ->> 'email', 'submitted', q.submitted_at is not null);
end $$;

-- Someone an admin only sent a login to (no details yet) is filled in, not added twice.
create function private.save_person(login uuid, name text, enrollment text, email text, phone text, branch text, year smallint)
  returns void language sql set search_path = '' as $$
  insert into public.profiles as x (id, name, enrollment, email, phone, branch, year) values (login, name, enrollment, email, phone, branch, year)
  on conflict (id) do update set name = excluded.name, enrollment = excluded.enrollment, phone = excluded.phone,
    branch = excluded.branch, year = excluded.year where x.role = 'user' and x.enrollment is null
$$;

create function public.quote_submit(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare
  q public.quotes;
  who uuid := coalesce(p ->> 'person', p ->> 'login');
  prints text[] := array[p ->> 'original', p ->> 'stored'];
  late boolean;
  payment uuid;
  email_id uuid;
begin
  select * into q from public.quotes
    where id = (p ->> 'id')::uuid and person_id is not distinct from (p ->> 'person')::uuid for update;
  if not found then raise exception 'quote_expired'; end if;
  -- The same submission twice, such as a double click, is one registration.
  if q.submitted_at is not null then return '{}'; end if;
  late := private.quote_is_late(q);
  if exists (select 1 from public.payments where original_fingerprint = any (prints) or stored_fingerprint = any (prints)) then
    raise exception 'same_screenshot';
  end if;
  if q.person_id is null then
    perform private.save_person(who, q.form ->> 'name', q.form ->> 'enrollment', q.form ->> 'email', q.form ->> 'phone',
      q.form ->> 'branch', (q.form ->> 'year')::smallint);
    email_id := private.queue_login_email(who);
  end if;
  insert into public.payments (person_id, amount, type, image_path, original_fingerprint, stored_fingerprint, late, discount)
    values (who, q.amount, q.type, q.image_path, p ->> 'original', p ->> 'stored', late,
      (select sum(value::integer) from jsonb_each_text(q.prices)) - q.amount)
    returning id into payment;
  insert into public.registrations (person_id, event_id, payment_id, price)
    select who, key, payment, value::integer from jsonb_each_text(q.prices);
  update public.quotes set submitted_at = now() where id = q.id;
  delete from public.uploads where path = q.image_path;
  return jsonb_build_object('emailId', email_id);
end $$;

-- A login without a profile, made in the last hour, is left over from a failed attempt, and can be used again.
-- So is one an admin sent (a profile with no details yet).
create function public.spare_login(p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(u.id) from auth.users u
  where u.email = p ->> 'email' and (
    (not exists (select 1 from public.profiles where id = u.id) and u.created_at > now() - interval '1 hour') -- an older login without a profile is the owner's, not a leftover
    or exists (select 1 from public.profiles where id = u.id and role = 'user' and enrollment is null))
$$;

create function public.club_add(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare
  who uuid := p ->> 'login';
  fee integer := (select club_fee from public.settings);
  payment uuid;
begin
  perform private.save_person(who, p ->> 'name', p ->> 'enrollment', p ->> 'email', p ->> 'phone', p ->> 'branch', (p ->> 'year')::smallint);
  insert into public.payments (person_id, amount, type) values (who, fee, 'club_member') returning id into payment;
  insert into public.registrations (person_id, event_id, payment_id, price) values (who, 'jpeg', payment, fee);
  return jsonb_build_object('emailId', private.queue_login_email(who));
end $$;

-- Participant

create function public.dashboard(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'person', jsonb_build_object('code', x.code, 'name', x.name, 'enrollment', coalesce(x.enrollment, ''), 'email', x.email,
      'phone', coalesce(x.phone, ''), 'branch', coalesce(x.branch, ''), 'year', coalesce(x.year, 0), 'isAdmin', x.role <> 'user'),
    'registered', x.role <> 'user' or x.enrollment is not null,
    'events', (select coalesce(jsonb_agg((private.event_json(e) - 'price' - 'seatsLeft')
        || jsonb_build_object('registeredAt', r.created_at, 'whatsappLink', nullif(e.whatsapp_link, ''), 'place', private.place(x.id, e.id))
        order by e.day, e.start_time, e.name), '[]')
      from public.registrations r join public.events e on e.id = r.event_id where r.person_id = x.id),
    'canAdd', (select coalesce(jsonb_agg(private.event_json(e) order by e.day, e.start_time, e.name), '[]') from public.events e
      where x.enrollment is not null and private.is_open(array[e.id])
        and not exists (select 1 from public.registrations where person_id = x.id and event_id = e.id)),
    'venue', s.venue, 'contact', jsonb_build_object('name', s.contact_name, 'phone', s.contact_phone),
    'certificates', s.certificates_on,
    'announcements', private.announcements(false),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'amount', amount, 'paidAt', paid_at,
      'hasImage', image_path is not null) order by paid_at), '[]') from public.payments where person_id = x.id),
    'team', (select private.team_json(team_id) from public.team_members where person_id = x.id),
    'canJoinTeam', exists (select 1 from public.registrations where person_id = x.id and event_id = 'treasure_hunt')
      and not exists (select 1 from public.team_members where person_id = x.id),
    'photoForm', (select jsonb_build_object('open', s.photo_form_open and now() <= s.photo_deadline, 'deadline', s.photo_deadline,
        'submittedAt', (select submitted_at from public.photos where person_id = x.id))
      from public.registrations where person_id = x.id and event_id = 'jpeg'))
  from public.profiles x, public.settings s where x.id = (p ->> 'person')::uuid
$$;

create function private.require_hunter(person uuid) returns void language plpgsql stable set search_path = '' as $$
begin
  if exists (select 1 from public.team_members where person_id = person) then raise exception 'already_in_team'; end if;
  if not exists (select 1 from public.registrations where person_id = person and event_id = 'treasure_hunt') then
    raise exception 'not_in_hunt';
  end if;
end $$;

create function private.make_team(people uuid[]) returns uuid language plpgsql set search_path = '' as $$
declare team uuid;
begin
  insert into public.teams (leader_id) values (people[1]) returning id into team;
  insert into public.team_members (team_id, person_id) select team, unnest(people);
  return team;
end $$;

create function public.team_create(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare team uuid;
begin
  perform private.require_hunter((p ->> 'person')::uuid);
  team := private.make_team(array[(p ->> 'person')::uuid]); -- a stable function would not see the new rows inside one statement
  return private.team_json(team);
end $$;

create function public.team_join(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare team uuid := (select id from public.teams where join_code = p ->> 'code');
begin
  perform private.require_hunter((p ->> 'person')::uuid);
  if team is null then raise exception 'wrong_code' using detail = 'code'; end if;
  insert into public.team_members (team_id, person_id) values (team, (p ->> 'person')::uuid);
  return private.team_json(team);
end $$;

create function private.require_photo_form(person uuid) returns void language plpgsql stable set search_path = '' as $$
begin
  if not exists (select 1 from public.registrations where person_id = person and event_id = 'jpeg') then
    raise exception 'not_in_jpeg';
  end if;
  if not (select photo_form_open and now() <= photo_deadline from public.settings) then raise exception 'photo_closed'; end if;
end $$;

create function public.photo_start(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare new_path text := gen_random_uuid();
begin
  perform private.require_photo_form((p ->> 'person')::uuid);
  insert into public.uploads (path, bucket, person_id) values (new_path, 'photos', (p ->> 'person')::uuid);
  return to_jsonb(new_path);
end $$;

create function public.photo_pending(p jsonb) returns jsonb language plpgsql stable set search_path = '' as $$
begin
  perform private.require_photo_form((p ->> 'person')::uuid);
  return (select to_jsonb(path) from public.uploads
    where person_id = (p ->> 'person')::uuid and bucket = 'photos' and created_at > now() - interval '24 hours'
    order by created_at desc limit 1);
end $$;

create function public.photo_submit(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare
  who uuid := p ->> 'person';
  new_path text := p ->> 'path';
begin
  perform private.require_photo_form(who);
  delete from public.uploads where path = new_path and person_id = who and bucket = 'photos';
  if not found then raise exception 'bad_image'; end if;
  insert into public.uploads (path, bucket, created_at) -- the replaced photo
    select image_path, 'photos', now() - interval '25 hours' from public.photos where person_id = who;
  insert into public.uploads (path, bucket, created_at) -- its small copy
    select small_path, 'photos', now() - interval '25 hours' from public.photos where person_id = who and small_path is not null;
  -- A new photo is not in the gallery until an admin chooses it again.
  insert into public.photos (person_id, image_path) values (who, new_path)
    on conflict (person_id) do update set image_path = new_path, submitted_at = now(), show = false, small_path = null;
  return to_jsonb(now());
end $$;

-- Emails

-- The answer is never shown, so nobody learns which addresses are registered.
create function public.email_request(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare
  who uuid := (select id from public.profiles where email = p ->> 'email');
  email_id uuid;
begin
  if who is null or exists (select 1 from public.emails where person_id = who and kind = p ->> 'kind'
      and created_at > now() - interval '15 minutes') then
    return null; -- the same answer as for an unknown address
  end if;
  if p ->> 'kind' = 'login' then return to_jsonb(private.queue_login_email(who)); end if;
  update public.emails set attempts = 0 where person_id = who and kind = 'forgot_password' and status in ('waiting', 'failed')
    returning id into email_id;
  if email_id is null then
    insert into public.emails (person_id, kind) values (who, 'forgot_password') returning id into email_id;
  end if;
  return to_jsonb(email_id);
end $$;

-- An admin sends a login or test email to any address. Someone not registered gets a login with no details, so that
-- they can register later. The owner is skipped for everyone else, with the same answer.
create function public.email_to(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare
  what text := p ->> 'kind';
  x public.profiles;
  email_id uuid;
begin
  select * into x from public.profiles where email = p ->> 'email';
  if not found then
    if p ->> 'login' is null then return jsonb_build_object('needsLogin', true); end if;
    insert into public.profiles (id, name, email) values ((p ->> 'login')::uuid, split_part(p ->> 'email', '@', 1), p ->> 'email')
      returning * into x;
  end if;
  if (x.role = 'super_admin' and p ->> 'role' <> 'super_admin')
     or exists (select 1 from public.emails e where e.person_id = x.id and e.kind = what and e.created_at > now() - interval '15 minutes') then
    return '{}';
  end if;
  insert into public.change_log (changed_by, what, target, new_value)
    values (private.actor(), 'email_' || what, x.id, jsonb_build_object('email', x.email));
  if what = 'login' then
    email_id := private.queue_login_email(x.id);
  else
    insert into public.emails (person_id, kind) values (x.id, what) returning id into email_id;
  end if;
  return jsonb_build_object('emailId', email_id);
end $$;

create function public.emails_queue(p jsonb) returns jsonb language sql set search_path = '' as $$
  select coalesce(jsonb_agg(private.queue_login_email(x.id)), '[]') from public.profiles x
  where x.id = any (private.list(p -> 'people')::uuid[]) and x.role <> 'super_admin'
$$;

-- Hands out emails to send, never more than the daily cap in any 24 hours.
create function public.emails_claim(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare room integer; result jsonb;
begin
  perform pg_advisory_xact_lock(450);
  select greatest(0, (select daily_email_cap from public.settings) - count(*)) into room from public.emails
    where (status = 'sent' and sent_at > now() - interval '24 hours')
       or (status = 'sending' and claimed_at > now() - interval '10 minutes');
  with candidates as (
      select id, kind, created_at from public.emails
      where (p -> 'ids' is null or id = any (private.list(p -> 'ids')::uuid[]))
        and ((status in ('waiting', 'failed') and attempts < 5)
          or (status = 'sending' and claimed_at <= now() - interval '10 minutes')) -- the server stopped halfway
      for update skip locked
    ), ranked as (
      select id, kind, row_number() over (order by kind <> 'login', created_at) rn from candidates
    ), picked as ( -- login emails first; the last 100 of the day are kept for them
      select id from ranked
      where rn <= least(room, (p ->> 'limit')::integer) and (kind = 'login' or rn <= room - 100)
    ), claimed as (
      update public.emails e set status = 'sending', attempts = e.attempts + 1, claimed_at = now()
      from picked where e.id = picked.id returning e.id, e.person_id, e.kind
    )
    -- The login email also gets what its template shows. Only for the email, never for permissions.
    select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'email', x.email, 'kind', c.kind, 'userId', x.id)
      || case when c.kind <> 'login' then '{}'::jsonb else jsonb_build_object('name', x.name, 'code', x.code,
        'venue', (select venue from public.settings),
        'events', (select coalesce(jsonb_agg(jsonb_build_object('name', e.name, 'type', e.type, 'minTeam', e.min_team,
            'maxTeam', e.max_team, 'day', e.day, 'startTime', to_char(e.start_time, 'HH24:MI')) order by e.day, e.start_time, e.name), '[]')
          from public.registrations r join public.events e on e.id = r.event_id where r.person_id = x.id)) end), '[]') into result
    from claimed c join public.profiles x on x.id = c.person_id;
  return result;
end $$;

create function public.email_done(p jsonb) returns jsonb language sql set search_path = '' as $$
  update public.emails set status = case when (p ->> 'ok')::boolean then 'sent' else 'failed' end,
    sent_at = case when (p ->> 'ok')::boolean then now() end
  where id = (p ->> 'id')::uuid and status = 'sending' returning 'null'::jsonb
$$;

-- Admin. The super_admin never appears in a list and cannot be changed here.

create function public.people(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  with found as (
    select x from public.profiles x
    where x.role <> 'super_admin'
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

create function public.log_export(p jsonb) returns jsonb language sql set search_path = '' as $$
  insert into public.change_log (changed_by, what, target) values (private.actor(), 'export', p ->> 'what') returning 'null'::jsonb
$$;

create function private.require_visible(person uuid) returns public.profiles language plpgsql stable set search_path = '' as $$
declare x public.profiles;
begin
  select * into x from public.profiles where id = person and role <> 'super_admin';
  if not found then raise exception 'not_found'; end if;
  return x;
end $$;

-- Returns the old details, so the server can put them back when the login cannot be changed.
create function public.person_update(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare old public.profiles := private.require_visible((p ->> 'person')::uuid);
begin
  -- Otherwise an admin could send another admin's password link to their own address.
  if old.role = 'admin' and old.id <> private.actor()
     and not exists (select 1 from public.profiles where id = private.actor() and role = 'super_admin') then
    raise exception 'other_admin';
  end if;
  -- Details that exist cannot be emptied.
  if old.enrollment is not null and nullif(p ->> 'enrollment', '') is null then
    raise exception 'invalid' using detail = 'enrollment';
  end if;
  update public.profiles set name = p ->> 'name', email = p ->> 'email', enrollment = nullif(p ->> 'enrollment', ''),
    phone = nullif(p ->> 'phone', ''), branch = nullif(p ->> 'branch', ''), year = nullif((p ->> 'year')::smallint, 0)
    where id = old.id;
  if old.email = p ->> 'email' then return '{}'; end if;
  -- A wrong address may belong to a stranger, so everything it could open is closed.
  delete from public.sessions where person_id = old.id;
  return jsonb_build_object('emailId', private.queue_login_email(old.id), 'old', jsonb_build_object('person', old.id,
    'name', old.name, 'email', old.email, 'enrollment', old.enrollment, 'phone', old.phone, 'branch', old.branch, 'year', old.year));
end $$;

create function public.registration_change(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare
  who uuid := (private.require_visible((p ->> 'person')::uuid)).id;
  wanted text[] := private.list(p -> 'events');
  added text[];
  removed public.registrations[];
  payment uuid := (select id from public.payments where person_id = who order by paid_at desc limit 1);
begin
  if cardinality(wanted) = 0 or payment is null
     or (select count(*) from public.events where id = any (wanted)) <> cardinality(wanted) then
    raise exception 'invalid' using detail = 'eventIds';
  end if;
  if not 'treasure_hunt' = any (wanted) and exists (select 1 from public.team_members where person_id = who) then
    raise exception 'in_team';
  end if;
  if not 'jpeg' = any (wanted) and exists (select 1 from public.photos where person_id = who) then
    raise exception 'has_photo';
  end if;
  select coalesce(array_agg(r order by r.event_id), '{}') into removed
    from public.registrations r where r.person_id = who and r.event_id <> all (wanted);
  select coalesce(array_agg(eid order by eid), '{}') into added
    from unnest(wanted) w(eid) where not exists (select 1 from public.registrations where person_id = who and event_id = eid);
  perform private.require_seats(added, null);
  -- A swapped event keeps its payment and price. An extra one costs nothing here: past payments never change.
  for i in 1 .. greatest(cardinality(added), cardinality(removed)) loop
    if i > cardinality(removed) then
      insert into public.registrations (person_id, event_id, payment_id, price) values (who, added[i], payment, 0);
    elsif i > cardinality(added) then
      delete from public.registrations where id = removed[i].id;
    else
      update public.registrations set event_id = added[i] where id = removed[i].id;
    end if;
  end loop;
  return null;
end $$;

create function public.screenshot(p jsonb) returns jsonb language plpgsql stable set search_path = '' as $$
declare path text;
begin
  select y.image_path into path from public.payments y join public.profiles x on x.id = y.person_id
    where y.id = (p ->> 'payment')::uuid and (y.person_id = (p ->> 'person')::uuid
      or ((p ->> 'admin')::boolean and x.role <> 'super_admin'));
  if path is null then raise exception 'not_found'; end if;
  return to_jsonb(path);
end $$;

create function public.teams_list(p jsonb) returns jsonb language sql stable set search_path = '' as
  $$ select coalesce(jsonb_agg(private.team_json(id) order by created_at, id), '[]') from public.teams $$;

create function public.admin_settings(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select private.site_json() || jsonb_build_object('dailyEmailCap', daily_email_cap,
    'events', (select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'day', day, 'startTime', to_char(start_time, 'HH24:MI'),
      'description', description, 'rules', rules, 'schedule', schedule, 'prizes', prizes, 'whatsappLink', nullif(whatsapp_link, ''),
      'seatLimit', seat_limit) order by day, start_time, name) from public.events),
    'announcements', private.announcements(true), 'faq', private.faq(),
    'photoForm', jsonb_build_object('open', photo_form_open, 'deadline', photo_deadline),
    'certificates', certificates_on, 'galleryPublished', gallery_published)
  from public.settings
$$;

create function public.settings_save(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
begin
  update public.settings set venue = nullif(p ->> 'venue', ''), contact_name = nullif(p #>> '{contact,name}', ''),
    contact_phone = nullif(p #>> '{contact,phone}', ''), tagline = nullif(p ->> 'tagline', ''), about = nullif(p ->> 'about', ''),
    privacy_note = nullif(p ->> 'privacyNote', ''), event_date = nullif(p ->> 'eventDate', '')::date,
    schedule = nullif(p ->> 'schedule', ''), prizes = nullif(p ->> 'prizes', ''), preview_title = nullif(p ->> 'previewTitle', ''),
    preview_description = nullif(p ->> 'previewDescription', ''), preview_image = nullif(p ->> 'previewImage', ''), daily_email_cap = (p ->> 'dailyEmailCap')::integer where id;
  update public.events e set name = x ->> 'name', day = nullif(x ->> 'day', '')::date,
    start_time = nullif(x ->> 'startTime', '')::time, description = coalesce(x ->> 'description', ''),
    rules = coalesce(x ->> 'rules', ''), schedule = coalesce(x ->> 'schedule', ''), prizes = coalesce(x ->> 'prizes', ''),
    whatsapp_link = coalesce(x ->> 'whatsappLink', ''), seat_limit = (x ->> 'seatLimit')::integer
    from jsonb_array_elements(p -> 'events') x where e.id = x ->> 'id';
  return null;
end $$;

create function public.faq_save(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
begin
  delete from public.faq where id is not null;
  insert into public.faq (position, question, answer)
    select n, x ->> 'question', x ->> 'answer' from jsonb_array_elements(p -> 'items') with ordinality t (x, n);
  return null;
end $$;

create function public.announcement_save(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare a public.announcements;
begin
  if p ->> 'id' is null then
    insert into public.announcements (title, body, published, created_by)
      values (p ->> 'title', p ->> 'body', (p ->> 'published')::boolean, private.actor()) returning * into a;
  else
    update public.announcements set title = p ->> 'title', body = p ->> 'body', published = (p ->> 'published')::boolean,
      edited_at = now() where id = (p ->> 'id')::uuid returning * into a;
    if not found then raise exception 'not_found'; end if;
  end if;
  return private.announcement_json(a);
end $$;

create function public.announcement_delete(p jsonb) returns jsonb language sql set search_path = '' as
  $$ delete from public.announcements where id = (p ->> 'id')::uuid returning 'null'::jsonb $$;

create function public.photo_form_save(p jsonb) returns jsonb language sql set search_path = '' as $$
  update public.settings set photo_form_open = (p ->> 'open')::boolean,
    photo_deadline = nullif(p ->> 'deadline', '')::timestamp at time zone 'Asia/Kolkata' where id returning 'null'::jsonb
$$;

create function public.photos_list(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  with found as (
    select f.person_id, x.code, x.name, x.enrollment, f.submitted_at, f.image_path, f.show, f.small_path is not null as has_copy
    from public.photos f join public.profiles x on x.id = f.person_id
    where x.role <> 'super_admin' and (p -> 'people' is null or f.person_id = any (private.list(p -> 'people')::uuid[]))
  )
  select jsonb_build_object('total', (select count(*) from found), 'rows', (select coalesce(jsonb_agg(jsonb_build_object(
      'personId', person_id, 'code', code, 'name', name, 'enrollment', enrollment, 'submittedAt', submitted_at, 'path', image_path, 'show', show, 'hasCopy', has_copy)
      order by submitted_at, person_id), '[]')
    from (select * from found order by submitted_at, person_id
          limit (p ->> 'size')::integer offset coalesce((p ->> 'offset')::integer, 0)) page))
$$;

-- Results, certificates and the public gallery

create function public.results_list(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('eventId', id, 'eventName', name, 'published', results_published,
    'winners', private.winners(id, true)) order by day, start_time, name), '[]') from public.events
$$;

-- Replaces the winners of one event. A person must be registered for it, a team must be a team of it.
create function public.results_save(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare
  event text := p ->> 'eventId';
  w jsonb;
begin
  if not exists (select 1 from public.events where id = event) then raise exception 'not_found'; end if;
  delete from public.results where event_id = event;
  for w in select * from jsonb_array_elements(p -> 'winners') loop
    if w ->> 'personId' is not null then
      perform private.require_visible((w ->> 'personId')::uuid);
      if not exists (select 1 from public.registrations where person_id = (w ->> 'personId')::uuid and event_id = event) then
        raise exception 'not_found';
      end if;
      insert into public.results (event_id, place, person_id) values (event, (w ->> 'place')::smallint, (w ->> 'personId')::uuid);
    else
      if not exists (select 1 from public.teams where id = (w ->> 'teamId')::uuid and event_id = event) then raise exception 'not_found'; end if;
      insert into public.results (event_id, place, team_id) values (event, (w ->> 'place')::smallint, (w ->> 'teamId')::uuid);
    end if;
  end loop;
  update public.events set results_published = (p ->> 'published')::boolean where id = event;
  return null;
end $$;

create function public.certificates_set(p jsonb) returns jsonb language sql set search_path = '' as
  $$ update public.settings set certificates_on = (p ->> 'on')::boolean where id returning 'null'::jsonb $$;

-- A place for the small copy of one photo.
create function public.gallery_copy_start(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare new_path text := gen_random_uuid();
begin
  if not exists (select 1 from public.photos where person_id = (p ->> 'person')::uuid) then raise exception 'not_found'; end if;
  insert into public.uploads (path, bucket, person_id) values (new_path, 'photos', (p ->> 'person')::uuid);
  return to_jsonb(new_path);
end $$;

create function public.gallery_copy_save(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare who uuid := p ->> 'person';
begin
  delete from public.uploads where path = p ->> 'path' and person_id = who and bucket = 'photos';
  if not found then raise exception 'bad_image'; end if;
  insert into public.uploads (path, bucket, created_at) -- the copy that is replaced
    select small_path, 'photos', now() - interval '25 hours' from public.photos where person_id = who and small_path is not null;
  update public.photos set small_path = p ->> 'path', show = false where person_id = who;
  if not found then raise exception 'not_found'; end if;
  return null;
end $$;

-- Shows exactly these photos, if they exist and have a small copy. Saving the list again is how one is taken off.
create function public.gallery_save(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare wanted uuid[] := private.list(p -> 'people')::uuid[];
begin
  update public.photos f set show = f.person_id = any (wanted)
    and f.small_path is not null and exists (select 1 from public.profiles where id = f.person_id and role <> 'super_admin');
  if (select count(*) from public.photos where show) <> cardinality(wanted) then raise exception 'not_found'; end if;
  update public.settings set gallery_published = (p ->> 'published')::boolean where id;
  return null;
end $$;

create function public.gallery(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'path', f.small_path) order by f.submitted_at, f.person_id), '[]')
  from public.photos f join public.profiles x on x.id = f.person_id, public.settings s
  where s.gallery_published and f.show and f.small_path is not null and x.role <> 'super_admin'
$$;

-- Owner

create function private.require_owner() returns void language plpgsql stable set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = private.actor() and role = 'super_admin') then
    raise exception 'forbidden';
  end if;
end $$;

-- These two run with the rights of the database owner, because the server itself cannot give roles.
-- They only ever switch between user and admin.
create function public.admin_add(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  x public.profiles;
  who uuid := p ->> 'login';
begin
  perform private.require_owner();
  select * into x from public.profiles where email = p ->> 'email';
  if found then
    if x.role = 'super_admin' then raise exception 'invalid' using detail = 'email'; end if;
    update public.profiles set role = 'admin' where id = x.id;
    return '{}';
  end if;
  if who is null then return jsonb_build_object('needsLogin', true); end if;
  insert into public.profiles (id, name, email, role) values (who, p ->> 'name', p ->> 'email', 'admin');
  insert into public.change_log (changed_by, what, target, new_value) values (private.actor(), 'profiles', who, '{"role": "admin"}');
  return jsonb_build_object('emailId', private.queue_login_email(who));
end $$;

create function public.admin_remove(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare x public.profiles;
begin
  perform private.require_owner();
  select * into x from public.profiles where id = (p ->> 'person')::uuid and role = 'admin';
  if not found then raise exception 'not_found'; end if;
  if x.enrollment is not null then
    update public.profiles set role = 'user' where id = x.id;
    return '{}';
  end if;
  update public.announcements set created_by = null where created_by = x.id;
  delete from public.emails where person_id = x.id;
  delete from public.profiles where id = x.id;
  return jsonb_build_object('deleteLogin', true);
end $$;

create function public.owner_settings(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('siteOpen', site_open, 'upiId', upi_id, 'payeeName', payee_name,
    'events', (select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'open', open) order by id) from public.events),
    'prices', jsonb_build_object('allThreePrice', all_three_price, 'clubFee', club_fee,
      'events', (select jsonb_agg(jsonb_build_object('id', id, 'price', price) order by id) from public.events)),
    'admins', (select coalesce(jsonb_agg(jsonb_build_object('personId', id, 'name', name, 'email', email) order by name), '[]')
      from public.profiles where role = 'admin'),
    'qrSlots', (select jsonb_agg(jsonb_build_object('amount', coalesce(t, q.amount), 'path', q.image_path,
        'inUse', t is not null and (q.upi_id is null or q.upi_id = s.upi_id)) order by t is null, coalesce(t, q.amount))
      from private.totals() t full join public.qr_images q on q.amount = t))
  from public.settings s
$$;

create function public.prices_save(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
begin
  update public.settings set all_three_price = (p ->> 'allThreePrice')::integer, club_fee = (p ->> 'clubFee')::integer where id;
  update public.events e set price = (x ->> 'price')::integer from jsonb_array_elements(p -> 'events') x where e.id = x ->> 'id';
  return null;
end $$;

create function public.upi_save(p jsonb) returns jsonb language sql set search_path = '' as $$
  update public.settings set upi_id = p ->> 'upiId', payee_name = nullif(p ->> 'payeeName', '') where id returning 'null'::jsonb
$$;

-- The hourly job removes the file.
create function private.drop_qr(total integer) returns void language sql set search_path = '' as $$
  with gone as (delete from public.qr_images where amount = total returning image_path)
  insert into public.uploads (path, bucket, created_at) select image_path, 'qr', now() - interval '25 hours' from gone
$$;

create function public.qr_save(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare total integer := p ->> 'amount';
begin
  if not exists (select 1 from private.totals() t where t = total) or (select upi_id from public.settings) is null then
    raise exception 'invalid' using detail = 'amount';
  end if;
  perform private.drop_qr(total);
  insert into public.qr_images (amount, image_path, upi_id, uploaded_by)
    select total, p ->> 'path', upi_id, private.actor() from public.settings;
  return null;
end $$;

create function public.qr_remove(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
begin
  perform private.drop_qr((p ->> 'amount')::integer);
  return null;
end $$;

create function public.open_set(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
begin
  if p ->> 'event' is null then
    if (p ->> 'open')::boolean and (select coalesce(upi_id, '') = '' from public.settings) then raise exception 'no_upi'; end if;
    update public.settings set site_open = (p ->> 'open')::boolean where id;
  else
    update public.events set open = (p ->> 'open')::boolean where id = p ->> 'event';
    if not found then raise exception 'not_found'; end if;
  end if;
  return null;
end $$;

create function public.money(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  with y as (select coalesce(sum(amount), 0) paid, coalesce(sum(discount), 0) discount,
      count(distinct person_id) people, count(distinct person_id) filter (where type = 'all') all_three from public.payments),
    r as (select coalesce(sum(price), 0) sum from public.registrations)
  -- The total follows the events people hold now. What was paid for events later taken off is shown apart, not in the total.
  select jsonb_build_object('total', r.sum - y.discount, 'allThreeDiscount', y.discount, 'removedEvents', y.paid + y.discount - r.sum,
    'allThreePeople', y.all_three, 'otherPeople', y.people - y.all_three,
    'perEvent', (select jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name,
        'people', (select count(*) from public.registrations where event_id = e.id),
        'amount', (select coalesce(sum(price), 0) from public.registrations where event_id = e.id)) order by e.id) from public.events e),
    'signUpsPerDay', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'people', people) order by day), '[]') from (
      select (first at time zone 'Asia/Kolkata')::date as day, count(*) as people
      from (select min(paid_at) as first from public.payments group by person_id) f group by 1) d))
  from y, r
$$;

-- People and teams as the team maker sees them. The key changes when any of it changes.
create function public.teams_state(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  with state as (
    select jsonb_build_object('min', e.min_team, 'max', e.max_team,
      'teams', (select coalesce(jsonb_agg(private.team_json(id) order by created_at, id), '[]') from public.teams),
      'loose', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name) order by r.created_at, x.id), '[]')
        from public.registrations r join public.profiles x on x.id = r.person_id
        where r.event_id = e.id and not exists (select 1 from public.team_members where person_id = x.id))) s
    from public.events e where e.id = 'treasure_hunt')
  select s || jsonb_build_object('key', md5(s::text)) from state
$$;

create function public.teams_apply(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
begin
  lock table public.teams, public.team_members in share row exclusive mode;
  if public.teams_state('{}') ->> 'key' <> p ->> 'key' then raise exception 'preview_outdated'; end if;
  insert into public.team_members (team_id, person_id)
    select (t ->> 'teamId')::uuid, x::uuid from jsonb_array_elements(p -> 'filled') t, jsonb_array_elements_text(t -> 'added') x;
  perform private.make_team(array(select x::uuid from jsonb_array_elements_text(t) x)) from jsonb_array_elements(p -> 'made') t;
  return null;
end $$;

create function public.person_move(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare
  who uuid := p ->> 'person';
  target uuid := p ->> 'team';
  source uuid := (select team_id from public.team_members where person_id = who);
  heir uuid := (select person_id from public.team_members where team_id = source and person_id <> who order by joined_at, person_id limit 1);
begin
  if source is not distinct from target then return null; end if;
  if target is not null and not exists (select 1 from public.teams where id = target) then raise exception 'not_found'; end if;
  update public.teams set leader_id = heir where id = source and leader_id = who and heir is not null;
  if source is null then
    perform private.require_hunter(who);
    insert into public.team_members (team_id, person_id) values (target, who);
  elsif target is null then
    delete from public.team_members where person_id = who;
  else
    update public.team_members set team_id = target, joined_at = now() where person_id = who;
  end if;
  if heir is null then delete from public.teams where id = source; end if;
  return null;
end $$;

-- Hourly job and backup

create function public.cleanup(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
begin
  delete from public.sessions where expires_at < now();
  delete from public.attempts where since < now() - interval '1 day';
  delete from public.quotes where created_at < now() - interval '24 hours';
  return (select coalesce(jsonb_agg(jsonb_build_object('bucket', bucket, 'path', path)), '[]')
    from (select * from public.uploads where created_at < now() - interval '24 hours' order by created_at limit 500) u);
end $$;

create function public.uploads_removed(p jsonb) returns jsonb language sql set search_path = '' as
  $$ delete from public.uploads where path = any (private.list(p -> 'paths')) returning 'null'::jsonb $$;

create function public.backup(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare
  t text;
  rows jsonb;
  tables jsonb := '{}';
  since timestamptz := (select case when (p ->> 'all')::boolean then null else last_backup_at end from public.settings);
  images jsonb;
begin
  foreach t in array '{profiles,events,payments,registrations,teams,team_members,results,quotes,photos,qr_images,emails,announcements,faq,settings,change_log}'::text[] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]'') from public.%I x', t) into rows;
    tables := tables || jsonb_build_object(t, rows);
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('bucket', bucket, 'path', path)), '[]') into images from (
    select 'screenshots' as bucket, image_path as path, paid_at as added from public.payments where image_path is not null
    union all select 'photos', image_path, submitted_at from public.photos
    union all select 'qr', image_path, uploaded_at from public.qr_images) i
    where since is null or added > since;
  update public.settings set last_backup_at = now() where id;
  return jsonb_build_object('tables', tables, 'images', images);
end $$;

-- Rights

do $$
declare f regprocedure;
begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and proargnames = '{p}' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
revoke execute on all functions in schema private from public;
grant usage on schema private to service_role;
grant execute on all functions in schema private to service_role;
