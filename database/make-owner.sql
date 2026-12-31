-- Run once in the Supabase SQL editor, after adding the owner under Authentication > Users > Add user.
-- Do this right after adding the owner and before registration opens: a login with no profile can be claimed by anyone
-- who registers with that email, for the first hour.
-- Replace the address below with the owner's, then run. The database allows only one owner.
insert into public.profiles (id, name, email, role)
select id, 'Owner', email, 'super_admin' from auth.users where email = 'CHANGE-ME@example.com';
