create extension if not exists pgcrypto;
create table if not exists public.admin_profiles(user_id uuid primary key references auth.users(id) on delete cascade,role text not null default 'admin' check(role in('admin')),created_at timestamptz not null default now());
create table if not exists public.couples(id uuid primary key default gen_random_uuid(),bride_name text not null,groom_name text not null,wedding_date date,location text not null default '',story text not null default '',slug text not null unique,gallery_password_hash text not null,cover_photo_path text,published boolean not null default false,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create table if not exists public.photos(id uuid primary key default gen_random_uuid(),couple_id uuid not null references public.couples(id) on delete cascade,event text not null check(event in('haldi','pre-wedding','wedding','reception')),storage_path text not null unique,original_name text not null default 'photo',caption text not null default '',sort_order integer not null default 0,created_at timestamptz not null default now());
create index if not exists photos_couple_event_order_idx on public.photos(couple_id,event,sort_order);
create table if not exists public.studio_settings(id integer primary key default 1 check(id=1),whatsapp text not null default '',instagram text not null default '',email text not null default '',phone text not null default '',tagline text not null default 'Every moment, a memory. Every memory, forever.',message text not null default 'Thank you for letting us be part of your story.');
insert into public.studio_settings(id) values(1) on conflict(id) do nothing;
alter table public.admin_profiles enable row level security;alter table public.couples enable row level security;alter table public.photos enable row level security;alter table public.studio_settings enable row level security;
revoke all on public.admin_profiles,public.couples,public.photos,public.studio_settings from anon,authenticated;
-- Create a PRIVATE Storage bucket named gallery-photos. Do not add public-read policies.
-- After creating the admin in Authentication > Users, add their UUID here:
-- insert into public.admin_profiles(user_id,role) values('YOUR_AUTH_USER_UUID','admin');
