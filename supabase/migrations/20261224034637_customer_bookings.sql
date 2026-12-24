-- Customer bookings: signed-in users can browse shops and book open slots.
-- Bank details stay owner-only, and customers only ever see their own bookings.

-- These owner policies used to rely on stylists being limited to the owner's rows. Stylists are
-- about to become readable by everyone signed in, so ownership has to be checked explicitly.
drop policy "Owners manage their services" on public.services;
create policy "Owners manage their services" on public.services
  for all to authenticated
  using (stylist_id in (
    select st.id from public.stylists st join public.shops sh on sh.id = st.shop_id
    where sh.owner_id = (select auth.uid())))
  with check (stylist_id in (
    select st.id from public.stylists st join public.shops sh on sh.id = st.shop_id
    where sh.owner_id = (select auth.uid())));

drop policy "Owners manage their slots" on public.stylist_slots;
create policy "Owners manage their slots" on public.stylist_slots
  for all to authenticated
  using (stylist_id in (
    select st.id from public.stylists st join public.shops sh on sh.id = st.shop_id
    where sh.owner_id = (select auth.uid())))
  with check (stylist_id in (
    select st.id from public.stylists st join public.shops sh on sh.id = st.shop_id
    where sh.owner_id = (select auth.uid())));

create policy "Signed-in users browse shops" on public.shops
  for select to authenticated using (true);
create policy "Signed-in users browse stylists" on public.stylists
  for select to authenticated using (true);
create policy "Signed-in users browse services" on public.services
  for select to authenticated using (true);

create type public.booking_status as enum ('reserved', 'cancelled');

-- Names, price and times are copied at booking time, so a customer's history stays right
-- when the barber later edits or removes a service.
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references auth.users (id) on delete cascade,
  stylist_id uuid references public.stylists (id) on delete set null,
  service_id uuid references public.services (id) on delete set null,
  slot_id uuid references public.stylist_slots (id) on delete set null,
  status public.booking_status not null default 'reserved',
  shop_name text not null,
  stylist_name text not null,
  service_name text not null,
  price_twd integer not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  check ((status = 'cancelled') = (cancelled_at is not null))
);
-- One active booking per slot. Cancelled bookings don't count, so the slot opens up again.
create unique index bookings_one_active_per_slot on public.bookings (slot_id)
  where status = 'reserved';
create index bookings_customer_id_idx on public.bookings (customer_id, created_at desc);
create index bookings_slot_id_idx on public.bookings (slot_id);
create index bookings_stylist_id_idx on public.bookings (stylist_id);
create index bookings_service_id_idx on public.bookings (service_id);

alter table public.bookings enable row level security;
revoke all on public.bookings from anon, authenticated;
grant select on public.bookings to authenticated;
create policy "Customers read their bookings" on public.bookings
  for select to authenticated using (customer_id = (select auth.uid()));

-- Bookings are only written by the functions below, which run with the owner's rights
-- and so check the caller themselves.

create function public.open_slots(p_stylist_id uuid)
returns table (id uuid, starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select s.id, s.starts_at, s.ends_at
  from public.stylist_slots s
  where s.stylist_id = p_stylist_id
    and s.starts_at > now()
    and not exists (
      select 1 from public.bookings b where b.slot_id = s.id and b.status = 'reserved')
  order by s.starts_at;
$$;

create function public.book_slot(p_slot_id uuid, p_service_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  new_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Sign in to book.' using errcode = '42501';
  end if;
  -- A slot that is already taken fails on bookings_one_active_per_slot (23505).
  insert into public.bookings (customer_id, stylist_id, service_id, slot_id,
    shop_name, stylist_name, service_name, price_twd, starts_at, ends_at)
  select auth.uid(), st.id, sv.id, sl.id, sh.name, st.name, sv.name, sv.price_twd,
    sl.starts_at, sl.ends_at
  from public.stylist_slots sl
  join public.stylists st on st.id = sl.stylist_id
  join public.shops sh on sh.id = st.shop_id
  join public.services sv on sv.stylist_id = st.id and sv.id = p_service_id
  where sl.id = p_slot_id
    and sl.starts_at > now()
    and sl.ends_at - sl.starts_at >= make_interval(mins => sv.duration_minutes)
  for share of sl
  returning id into new_id;
  if new_id is null then
    raise exception 'This service and time can''t be booked.' using errcode = 'BK001';
  end if;
  return new_id;
end;
$$;

create function public.cancel_booking(p_booking_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.bookings
  set status = 'cancelled', cancelled_at = now()
  where id = p_booking_id and customer_id = auth.uid()
    and status = 'reserved' and starts_at > now();
  if not found then
    raise exception 'This booking can''t be cancelled.' using errcode = 'BK002';
  end if;
end;
$$;

revoke execute on function public.open_slots(uuid), public.book_slot(uuid, uuid),
  public.cancel_booking(uuid) from public, anon;
grant execute on function public.open_slots(uuid), public.book_slot(uuid, uuid),
  public.cancel_booking(uuid) to authenticated;

-- A barber can't remove or move a slot that a customer still holds.
create function public.protect_booked_slot()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.bookings b
    where b.slot_id = old.id and b.status = 'reserved' and b.ends_at > now()) then
    raise exception 'A customer has booked this slot.' using errcode = 'BK003';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;
revoke execute on function public.protect_booked_slot() from public, anon, authenticated;
create trigger protect_booked_slot before update or delete on public.stylist_slots
  for each row execute function public.protect_booked_slot();
