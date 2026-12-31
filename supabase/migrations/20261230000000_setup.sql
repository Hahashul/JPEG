-- Tables and access rules for the JPEG event site. Amounts are whole rupees.
-- Browsers can only read, and only what a policy below allows. All writes use the secret key (service_role).

create schema private;
revoke all on schema private from public;

create table public.profiles (
  id uuid primary key references auth.users (id),
  name text not null check (btrim(name) <> ''),
  enrollment text not null check (enrollment ~ '^[A-Z0-9]{6,20}$'),
  email text not null unique check (email = lower(email) and email ~ '^[^\s@]+@[^\s@]+$'),
  phone text not null check (phone ~ '^[0-9]{10}$'),
  branch text not null,
  year smallint not null check (year between 1 and 6),
  role text not null default 'user' check (role in ('user', 'admin', 'super_admin')),
  created_at timestamptz not null default now()
);

-- In the 7th place of an 11-character number, O and 0 count as the same.
create unique index unique_enrollment on public.profiles
  ((case when enrollment ~ '^.{6}O.{4}$' then overlay(enrollment placing '0' from 7) else enrollment end));

create unique index only_one_super_admin on public.profiles (role) where role = 'super_admin';

create table public.events (
  id text primary key check (id ~ '^[a-z0-9_]+$'),
  name text not null,
  type text not null check (type in ('team', 'solo')),
  price integer not null check (price >= 0),
  min_team smallint not null default 1,
  max_team smallint not null default 1,
  day date,
  start_time time,
  description text not null default '',
  rules text not null default '',
  seat_limit integer check (seat_limit >= 0),
  open boolean not null default true,
  schedule text not null default '',
  prizes text not null default '',
  whatsapp_link text not null default '', -- only for people registered for the event, never granted to anon
  results_published boolean not null default false,
  -- With keep_core_events below, this gives exactly one team event.
  check ((type = 'team') = (id = 'treasure_hunt')),
  check (case type when 'team' then min_team between 2 and max_team and max_team <= 4
                   else min_team = 1 and max_team = 1 end)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.profiles (id),
  amount integer not null check (amount >= 0),
  type text not null check (type in ('all', 'single', 'two_events', 'upgrade', 'club_member')),
  image_path text unique,
  original_fingerprint text unique,
  stored_fingerprint text unique,
  late boolean not null default false,
  paid_at timestamptz not null default now(),
  unique (id, person_id),
  check (num_nonnulls(image_path, original_fingerprint, stored_fingerprint) = 3
      or (type = 'club_member' and num_nonnulls(image_path, original_fingerprint, stored_fingerprint) = 0))
);

create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.profiles (id),
  event_id text not null references public.events (id),
  payment_id uuid not null,
  price integer not null check (price >= 0),
  created_at timestamptz not null default now(),
  unique (person_id, event_id),
  foreign key (payment_id, person_id) references public.payments (id, person_id)
);
create index on public.registrations (event_id);
create index on public.registrations (payment_id);
create index on public.payments (person_id);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  event_id text not null default 'treasure_hunt' references public.events (id) check (event_id = 'treasure_hunt'),
  leader_id uuid not null,
  join_code text not null unique check (join_code ~ '^[A-Z0-9]{6}$'),
  created_at timestamptz not null default now()
);

create table public.team_members (
  person_id uuid primary key, -- one team per person
  team_id uuid not null references public.teams (id) on delete cascade,
  event_id text not null default 'treasure_hunt' check (event_id = 'treasure_hunt'),
  joined_at timestamptz not null default now(),
  unique (team_id, person_id),
  foreign key (person_id, event_id) references public.registrations (person_id, event_id)
);

-- The leader is always a member. Checked at commit, so team and first member can be saved together.
alter table public.teams add foreign key (id, leader_id)
  references public.team_members (team_id, person_id) deferrable initially deferred;

create table public.quotes (
  id uuid primary key default gen_random_uuid(),
  person_id uuid references public.profiles (id), -- empty for a new registration
  form jsonb not null default '{}',
  event_ids text[] not null check (cardinality(event_ids) > 0),
  amount integer not null check (amount >= 0),
  image_path text unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 minutes',
  check (expires_at = created_at + interval '30 minutes')
);

create table public.qr_images (
  amount integer primary key check (amount > 0),
  image_path text not null,
  upi_id text not null,
  uploaded_by uuid not null references public.profiles (id),
  uploaded_at timestamptz not null default now()
);

create table public.photos (
  person_id uuid primary key, -- one photo per person
  event_id text not null default 'jpeg' check (event_id = 'jpeg'),
  image_path text not null unique,
  submitted_at timestamptz not null default now(),
  show boolean not null default false, -- chosen by an admin for the public gallery
  small_path text unique, -- the small copy (100 KB at most) that the gallery shows; the full photo stays private
  foreign key (person_id, event_id) references public.registrations (person_id, event_id)
);

create table public.results (
  id uuid primary key default gen_random_uuid(),
  event_id text not null references public.events (id),
  place smallint not null check (place between 1 and 10),
  person_id uuid references public.profiles (id),
  team_id uuid references public.teams (id) on delete cascade,
  check (num_nonnulls(person_id, team_id) = 1),
  unique (event_id, person_id),
  unique (event_id, team_id)
);

create table public.emails (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.profiles (id),
  kind text not null check (kind in ('login', 'forgot_password')),
  status text not null default 'waiting' check (status in ('waiting', 'sending', 'sent', 'failed')),
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  check ((status = 'sent') = (sent_at is not null))
);
create unique index one_unsent_login_email on public.emails (person_id) where kind = 'login' and status <> 'sent';

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  published boolean not null default false,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  edited_at timestamptz not null default now()
);

create table public.faq (
  id uuid primary key default gen_random_uuid(),
  position integer not null default 0,
  question text not null,
  answer text not null
);

create table public.settings (
  id boolean primary key default true check (id), -- only one row can exist
  site_open boolean not null default false,
  all_three_price integer not null check (all_three_price >= 0),
  club_fee integer not null check (club_fee >= 0),
  upi_id text,
  payee_name text,
  venue text,
  contact_name text,
  contact_phone text,
  tagline text,
  about text,
  privacy_note text,
  daily_email_cap integer not null default 450 check (daily_email_cap >= 0),
  photo_form_open boolean not null default false,
  photo_deadline timestamptz,
  event_date date default '2027-01-30', -- the countdown
  preview_title text,
  preview_description text,
  preview_image text,
  schedule text,
  prizes text,
  certificates_on boolean not null default false,
  gallery_published boolean not null default false,
  check (not site_open or coalesce(upi_id, '') <> ''),
  check (not photo_form_open or photo_deadline is not null)
);

create table public.change_log (
  id bigint generated always as identity primary key,
  changed_by uuid, -- empty when the owner edits in the Supabase dashboard
  changed_at timestamptz not null default now(),
  what text not null,
  target text,
  old_value jsonb,
  new_value jsonb
);

-- Starting values (before the change log starts)

insert into public.events (id, name, type, price, min_team, max_team) values
  ('treasure_hunt', 'Treasure Hunt', 'team', 69, 3, 4),
  ('rps', 'Rock Paper Scissor', 'solo', 49, 1, 1),
  ('jpeg', 'JPEG', 'solo', 49, 1, 1);
insert into public.settings (all_three_price, club_fee) values (149, 39);

-- Rules that need code

create function private.refuse() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception '% on % is not allowed', tg_op, tg_table_name;
end $$;

create trigger payments_are_final before update or delete on public.payments
  for each row execute function private.refuse();
create trigger payments_keep_all before truncate on public.payments
  for each statement execute function private.refuse();

create trigger keep_core_events before delete on public.events
  for each row when (old.id in ('treasure_hunt', 'rps', 'jpeg')) execute function private.refuse();
create trigger keep_core_event_ids before update on public.events
  for each row when (old.id in ('treasure_hunt', 'rps', 'jpeg') and old.id <> new.id)
  execute function private.refuse();

create function private.check_team_size() returns trigger language plpgsql set search_path = '' as $$
begin
  -- Locking the team makes two people who join at once take turns.
  perform 1 from public.teams where id = new.team_id for update;
  if (select count(*) from public.team_members where team_id = new.team_id and person_id <> new.person_id)
     >= (select max_team from public.events where id = new.event_id) then
    raise exception 'team is full';
  end if;
  return new;
end $$;
create trigger team_size before insert or update on public.team_members
  for each row execute function private.check_team_size();

-- The server names the acting admin in the x-actor request header.
create function private.log_change() returns trigger language plpgsql security definer set search_path = '' as $$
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
      from jsonb_each(o) e where e.value is distinct from n -> e.key;
    if o is null then return null; end if;
  end if;
  insert into public.change_log (changed_by, what, target, old_value, new_value)
    values (actor, tg_table_name, target, o, n);
  return null;
end $$;

create trigger log_change after update on public.settings
  for each row execute function private.log_change('id');
create trigger log_change after insert or update or delete on public.events
  for each row execute function private.log_change('id');
create trigger log_change after insert or update or delete on public.results
  for each row execute function private.log_change('id');
create trigger log_change after insert or update or delete on public.qr_images
  for each row execute function private.log_change('amount');
create trigger log_change after update or delete on public.profiles
  for each row execute function private.log_change('id');
create trigger log_change after insert or update or delete on public.registrations
  for each row execute function private.log_change('person_id');
create trigger log_change after update or delete on public.team_members
  for each row execute function private.log_change('person_id');

-- Access: everything refused, then only the reads below

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

alter default privileges in schema public revoke all on tables from anon, authenticated;
revoke all on all tables in schema public from anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
grant select on all tables in schema public to service_role;
-- Without role: the server cannot make anyone an admin. The owner does that in Supabase.
grant insert (id, name, enrollment, email, phone, branch, year),
  update (name, enrollment, email, phone, branch, year) on public.profiles to service_role;
grant insert, update on public.registrations, public.teams, public.team_members, public.quotes,
  public.qr_images, public.photos, public.emails, public.announcements, public.faq, public.results to service_role;
grant insert on public.payments, public.change_log to service_role;
grant update on public.events, public.settings to service_role;
grant delete on public.results, public.registrations, public.teams, public.team_members, public.quotes, public.qr_images,
  public.photos, public.announcements, public.faq to service_role;

-- Not whatsapp_link: the server gives it only to people registered for the event.
grant select (id, name, type, price, min_team, max_team, day, start_time, description, rules, seat_limit, open, schedule, prizes,
  results_published) on public.events to anon, authenticated;
grant select on public.announcements, public.faq to anon, authenticated;
-- Left out on purpose: club_fee, upi_id, payee_name, daily_email_cap. The payment page gets the UPI details from the server.
grant select (id, site_open, all_three_price, venue, contact_name, contact_phone, tagline, about, privacy_note,
  photo_form_open, photo_deadline, event_date, preview_title, preview_description, preview_image, schedule, prizes) on public.settings to anon, authenticated;
grant select on public.profiles, public.registrations, public.payments, public.teams, public.team_members,
  public.photos to authenticated;

-- Skips row level security, because a policy on team_members cannot read team_members itself.
create function private.my_team() returns uuid language sql stable security definer set search_path = '' as
  $$ select team_id from public.team_members where person_id = auth.uid() $$;
revoke execute on all functions in schema private from public;
grant usage on schema private to authenticated;
grant execute on function private.my_team() to authenticated;

create policy "anyone reads events" on public.events for select to anon, authenticated using (true);
create policy "anyone reads published" on public.announcements for select to anon, authenticated using (published);
create policy "anyone reads faq" on public.faq for select to anon, authenticated using (true);
create policy "anyone reads settings" on public.settings for select to anon, authenticated using (true);
create policy "own profile" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "own registrations" on public.registrations for select to authenticated using (person_id = (select auth.uid()));
create policy "own payments" on public.payments for select to authenticated using (person_id = (select auth.uid()));
create policy "own photo" on public.photos for select to authenticated using (person_id = (select auth.uid()));
create policy "own team" on public.teams for select to authenticated using (id = (select private.my_team()));
create policy "own team members" on public.team_members for select to authenticated using (team_id = (select private.my_team()));

-- Private image storage. No storage policies, so only the server and its short links can reach the files.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('screenshots', 'screenshots', false, 409600, '{image/jpeg,image/png,image/webp}'),
  ('photos', 'photos', false, 1048576, '{image/jpeg,image/png,image/webp}'),
  ('qr', 'qr', false, 409600, '{image/jpeg,image/png,image/webp}');
