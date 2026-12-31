-- Tests and local work only: the parts of Supabase that the migrations and local/supabase.ts rely on.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text unique,
  created_at timestamptz not null default now(), password text, recovery_hash text unique, recovery_sent_at timestamptz,
  user_metadata jsonb not null default '{}');
create function auth.uid() returns uuid language sql stable as
  $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;

create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (bucket text references storage.buckets (id), path text, type text, body bytea, primary key (bucket, path));

-- No default rights on public, as in the real project: the migrations must grant everything themselves.
revoke all on schema public from public;
alter default privileges revoke execute on functions from public;
