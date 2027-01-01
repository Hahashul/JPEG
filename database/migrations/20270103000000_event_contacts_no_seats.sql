-- Each event can have its own contact (name and phone), and seat limits are gone. Paste this in the SQL editor as it is (one transaction).
-- The order with the site does not matter. Site first: seats still count and contacts stay empty until this is run. Migration first: an older site
-- keeps working (it sees no seat limit, its Settings page ignores the contact boxes, and saving there never clears a contact).
begin;

alter table public.events add column contact_name text, add column contact_phone text;

-- No event is refused for seats any more. seatsLeft stays in the event data as null ("no limit") only for an older site version.
create or replace function private.require_seats(ids text[], email text) returns void language plpgsql set search_path = '' as $$
begin
  return;
end $$;

create or replace function private.event_json(e public.events) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', e.id, 'name', e.name, 'type', e.type, 'price', e.price, 'minTeam', e.min_team,
    'maxTeam', e.max_team, 'day', e.day, 'startTime', to_char(e.start_time, 'HH24:MI'), 'description', e.description,
    'rules', e.rules, 'schedule', e.schedule, 'prizes', e.prizes, 'open', e.open, 'seatsLeft', null,
    'contact', jsonb_build_object('name', nullif(e.contact_name, ''), 'phone', nullif(e.contact_phone, '')))
$$;

create or replace function public.admin_settings(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select private.site_json() || jsonb_build_object('dailyEmailCap', daily_email_cap,
    'events', (select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'day', day, 'startTime', to_char(start_time, 'HH24:MI'),
      'description', description, 'rules', rules, 'schedule', schedule, 'prizes', prizes, 'whatsappLink', nullif(whatsapp_link, ''),
      'contact', jsonb_build_object('name', nullif(contact_name, ''), 'phone', nullif(contact_phone, ''))) order by day, start_time, name) from public.events),
    'announcements', private.announcements(true), 'faq', private.faq(),
    'photoForm', jsonb_build_object('open', photo_form_open, 'deadline', photo_deadline),
    'certificates', certificates_on, 'galleryPublished', gallery_published)
  from public.settings
$$;

-- An older site version does not send the contact, so a missing contact is left as it is, never cleared.
create or replace function public.settings_save(p jsonb) returns jsonb language plpgsql set search_path = '' as $$
begin
  update public.settings set venue = nullif(p ->> 'venue', ''), contact_name = nullif(p #>> '{contact,name}', ''),
    contact_phone = nullif(p #>> '{contact,phone}', ''), tagline = nullif(p ->> 'tagline', ''), about = nullif(p ->> 'about', ''),
    privacy_note = nullif(p ->> 'privacyNote', ''), event_date = nullif(p ->> 'eventDate', '')::date,
    schedule = nullif(p ->> 'schedule', ''), prizes = nullif(p ->> 'prizes', ''), preview_title = nullif(p ->> 'previewTitle', ''),
    preview_description = nullif(p ->> 'previewDescription', ''), preview_image = nullif(p ->> 'previewImage', ''), daily_email_cap = (p ->> 'dailyEmailCap')::integer where id;
  update public.events e set name = x ->> 'name', day = nullif(x ->> 'day', '')::date,
    start_time = nullif(x ->> 'startTime', '')::time, description = coalesce(x ->> 'description', ''),
    rules = coalesce(x ->> 'rules', ''), schedule = coalesce(x ->> 'schedule', ''), prizes = coalesce(x ->> 'prizes', ''),
    whatsapp_link = coalesce(x ->> 'whatsappLink', ''),
    contact_name = case when x ? 'contactName' then nullif(x ->> 'contactName', '') else e.contact_name end,
    contact_phone = case when x ? 'contactPhone' then nullif(x ->> 'contactPhone', '') else e.contact_phone end
    from jsonb_array_elements(p -> 'events') x where e.id = x ->> 'id';
  return null;
end $$;

drop function private.seats_left(text, text);
alter table public.events drop column seat_limit; -- every existing limit stops applying

commit;
