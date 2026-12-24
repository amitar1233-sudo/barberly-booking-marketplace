-- Shop management: one shop per owner, its private payout details, stylists, services and slots.
-- Every table is readable and writable only by the shop's owner. Access is decided by
-- shops.owner_id, never by user_metadata.role, which users can edit themselves.

create extension if not exists btree_gist with schema extensions;

create table public.shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  min_age smallint not null default 0 check (min_age between 0 and 120),
  max_age smallint not null default 120 check (max_age between 0 and 120),
  created_at timestamptz not null default now(),
  check (min_age <= max_age)
);

-- Kept apart from shops so that shops can become public later without exposing bank details.
create table public.shop_payment_details (
  shop_id uuid primary key references public.shops (id) on delete cascade,
  bank_name text not null check (char_length(trim(bank_name)) between 1 and 80),
  bank_code text not null check (bank_code ~ '^[0-9]{3}$'),
  branch_name text not null default '' check (char_length(branch_name) <= 80),
  account_name text not null check (char_length(trim(account_name)) between 1 and 80),
  account_number text not null check (account_number ~ '^[0-9-]{6,20}$'),
  updated_at timestamptz not null default now()
);

create table public.stylists (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  specialty text not null check (char_length(trim(specialty)) between 1 and 80),
  bio text not null default '' check (char_length(bio) <= 500),
  style_name text not null check (char_length(trim(style_name)) between 1 and 80),
  style_image_path text not null,
  created_at timestamptz not null default now()
);
create index stylists_shop_id_idx on public.stylists (shop_id);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  stylist_id uuid not null references public.stylists (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 300),
  price_twd integer not null check (price_twd between 0 and 100000),
  duration_minutes smallint not null check (duration_minutes between 5 and 480),
  created_at timestamptz not null default now()
);
create index services_stylist_id_idx on public.services (stylist_id);

create table public.stylist_slots (
  id uuid primary key default gen_random_uuid(),
  stylist_id uuid not null references public.stylists (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at),
  -- A stylist can't be in two places at once.
  constraint stylist_slots_no_overlap
    exclude using gist (stylist_id with =, tstzrange(starts_at, ends_at) with &&)
);

alter table public.shops enable row level security;
alter table public.shop_payment_details enable row level security;
alter table public.stylists enable row level security;
alter table public.services enable row level security;
alter table public.stylist_slots enable row level security;

revoke all on public.shops, public.shop_payment_details, public.stylists, public.services,
  public.stylist_slots from anon, authenticated;
grant select, insert, update, delete on public.shops, public.shop_payment_details,
  public.stylists, public.services, public.stylist_slots to authenticated;

create policy "Owners manage their shop" on public.shops
  for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "Owners manage their payment details" on public.shop_payment_details
  for all to authenticated
  using (shop_id in (select id from public.shops where owner_id = (select auth.uid())))
  with check (shop_id in (select id from public.shops where owner_id = (select auth.uid())));

create policy "Owners manage their stylists" on public.stylists
  for all to authenticated
  using (shop_id in (select id from public.shops where owner_id = (select auth.uid())))
  with check (shop_id in (select id from public.shops where owner_id = (select auth.uid())));

-- stylists is itself limited to the owner's rows, so these follow the same ownership.
create policy "Owners manage their services" on public.services
  for all to authenticated
  using (stylist_id in (select id from public.stylists))
  with check (stylist_id in (select id from public.stylists));

create policy "Owners manage their slots" on public.stylist_slots
  for all to authenticated
  using (stylist_id in (select id from public.stylists))
  with check (stylist_id in (select id from public.stylists));

-- Style photos are meant to be seen, so the bucket is public to read by URL.
-- Each owner can only write inside the folder named after their user id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('style-images', 'style-images', true, 5242880,
        array['image/png', 'image/jpeg', 'image/webp']);

create policy "Owners read their style images" on storage.objects
  for select to authenticated
  using (bucket_id = 'style-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Owners add their style images" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'style-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Owners delete their style images" on storage.objects
  for delete to authenticated
  using (bucket_id = 'style-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
