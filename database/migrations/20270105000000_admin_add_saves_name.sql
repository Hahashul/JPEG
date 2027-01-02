-- Adding an admin whose email already has an account now also saves the typed name,
-- and sends the set-password invite, unless that person registered for an event
-- (a registered student keeps their name and their password, and gets no email).
-- Safe to run once by hand in the Supabase SQL editor.
begin;

create or replace function public.admin_add(p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  x public.profiles;
  who uuid := p ->> 'login';
begin
  perform private.require_owner();
  select * into x from public.profiles where email = p ->> 'email';
  if found then
    if x.role = 'super_admin' then raise exception 'invalid' using detail = 'email'; end if;
    update public.profiles set role = 'admin' where id = x.id;
    if not exists (select 1 from public.registrations where person_id = x.id) then
      update public.profiles set name = p ->> 'name' where id = x.id;
      return jsonb_build_object('emailId', private.queue_login_email(x.id));
    end if;
    return '{}';
  end if;
  if who is null then return jsonb_build_object('needsLogin', true); end if;
  insert into public.profiles (id, name, email, role) values (who, p ->> 'name', p ->> 'email', 'admin');
  insert into public.change_log (changed_by, what, target, new_value) values (private.actor(), 'profiles', who, '{"role": "admin"}');
  return jsonb_build_object('emailId', private.queue_login_email(who));
end $$;

commit;
