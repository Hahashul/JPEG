-- The "Thank you for registering" email: sent when a logged-in person adds events. Paste this in the SQL editor as it is (one transaction).
-- Safe in either order with the site: an older site never sends these emails (they wait), a newer site works before this file is run.
begin;

alter table public.emails drop constraint emails_kind_check,
  add check (kind in ('login', 'forgot_password', 'test', 'thanks'));
-- Adding events twice before the first email goes out is one email (it lists all the events when it is sent).
create unique index one_unsent_thanks_email on public.emails (person_id) where kind = 'thanks' and status <> 'sent';

create function private.queue_thanks_email(person uuid) returns uuid language sql set search_path = '' as $$
  insert into public.emails as e (person_id, kind) values (person, 'thanks')
  on conflict (person_id) where kind = 'thanks' and status <> 'sent'
    do update set status = case e.status when 'sending' then 'sending' else 'waiting' end, attempts = 0
  returning id
$$;
revoke execute on function private.queue_thanks_email(uuid) from public;
grant execute on function private.queue_thanks_email(uuid) to service_role;

create or replace function public.quote_submit(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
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
  else
    email_id := private.queue_thanks_email(who); -- events added later: the thank-you email, no password link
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

create or replace function public.emails_claim(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare room integer; result jsonb;
begin
  perform pg_advisory_xact_lock(450);
  select greatest(0, (select daily_email_cap from public.settings) - count(*)) into room from public.emails
    where (status = 'sent' and sent_at > now() - interval '24 hours')
       or (status = 'sending' and claimed_at > now() - interval '10 minutes');
  with candidates as (
      select id, kind, created_at from public.emails
      where (p -> 'ids' is null or id = any (private.list(p -> 'ids')::uuid[]))
        and (kind <> 'thanks' or p ->> 'thanks' = 'true') -- only a site version that knows this email hands it out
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
    -- The login and thank-you emails also get what its template shows. Only for the email, never for permissions.
    select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'email', x.email, 'kind', c.kind, 'userId', x.id)
      || case when c.kind not in ('login', 'thanks') then '{}'::jsonb else jsonb_build_object('name', x.name, 'code', x.code,
        'branch', x.branch, 'year', x.year, 'enrollment', x.enrollment,
        'paid', (select coalesce(sum(amount), 0) from public.payments where person_id = x.id),
        'venue', (select venue from public.settings),
        'events', (select coalesce(jsonb_agg(jsonb_build_object('name', e.name, 'type', e.type, 'minTeam', e.min_team,
            'maxTeam', e.max_team, 'day', e.day, 'startTime', to_char(e.start_time, 'HH24:MI')) order by e.day, e.start_time, e.name), '[]')
          from public.registrations r join public.events e on e.id = r.event_id where r.person_id = x.id)) end), '[]') into result
    from claimed c join public.profiles x on x.id = c.person_id;
  return result;
end $$;

commit;
