-- Run once in the SQL editor to clear test people before opening. Keeps events, settings, FAQ, announcements,
-- QR images, the owner and admins. Payment screenshots and photos are queued for the hourly job to delete.
begin;
set local session_replication_role = replica; -- lets the payment rules step aside for this one clean-up

insert into public.uploads (path, bucket, created_at)
  select image_path, 'screenshots', now() - interval '25 hours' from public.payments where image_path is not null
  union all select image_path, 'photos', now() - interval '25 hours' from public.photos
  union all select small_path, 'photos', now() - interval '25 hours' from public.photos where small_path is not null
  on conflict do nothing;

delete from public.photos;
delete from public.results;
delete from public.team_members;
delete from public.teams;
delete from public.registrations where person_id in (select id from public.profiles where role = 'user');
delete from public.payments where person_id in (select id from public.profiles where role = 'user');
delete from public.emails;
delete from public.quotes;
delete from public.sessions where person_id in (select id from public.profiles where role = 'user');
delete from public.attempts;
create temporary table gone on commit drop as select id from public.profiles where role = 'user';
delete from public.profiles where id in (select id from gone);
delete from auth.users where id in (select id from gone);
delete from public.change_log;
update public.settings set last_backup_at = null;
-- The test numbers go; real numbers start after the highest one still held by someone who stays (no number is given twice).
select setval('public.person_numbers', coalesce((select max(substr(code, 6)::bigint) from public.profiles), 0) + 1, false);
select setval('public.team_numbers', 1, false);

commit;
