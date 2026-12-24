-- Payments, the platform's 20% commission, and payouts from the platform to shops.
-- Payments are SIMULATED: pay_booking records one without charging anybody. Before taking real
-- money, replace it with a payment provider whose webhook writes the payment instead.

-- Who may run payouts. Rows are added by hand in SQL; no API role can write here.
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;
grant select on public.admins to authenticated;
create policy "Admins see their own row" on public.admins
  for select to authenticated using (user_id = (select auth.uid()));

create function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create type public.payout_status as enum ('pending', 'transferred');

-- One bank transfer to one shop. The bank account is copied when the payout is built, so the
-- record shows where the money went even if the shop changes its account later.
create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid references public.shops (id) on delete set null,
  shop_name text not null,
  status public.payout_status not null default 'pending',
  payment_count integer not null check (payment_count > 0),
  gross_twd integer not null,
  platform_fee_twd integer not null,
  shop_cut_twd integer not null,
  bank_name text not null,
  bank_code text not null,
  account_name text not null,
  account_number text not null,
  note text not null default '' check (char_length(note) <= 200),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  transferred_at timestamptz,
  check (gross_twd = platform_fee_twd + shop_cut_twd),
  check ((status = 'transferred') = (transferred_at is not null))
);
create index payouts_shop_id_idx on public.payouts (shop_id);
create index payouts_created_by_idx on public.payouts (created_by);

-- Money received for a booking and how it is split. Owed to the shop while payout_id is null.
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid unique references public.bookings (id) on delete set null,
  shop_id uuid references public.shops (id) on delete set null,
  payout_id uuid references public.payouts (id) on delete restrict,
  shop_name text not null,
  stylist_name text not null,
  service_name text not null,
  method text not null check (method in ('simulated')),
  gross_twd integer not null check (gross_twd > 0),
  platform_fee_twd integer not null check (platform_fee_twd >= 0),
  shop_cut_twd integer not null check (shop_cut_twd >= 0),
  paid_at timestamptz not null default now(),
  check (gross_twd = platform_fee_twd + shop_cut_twd)
);
create index payments_shop_id_idx on public.payments (shop_id);
create index payments_payout_id_idx on public.payments (payout_id);

alter table public.payouts enable row level security;
alter table public.payments enable row level security;
revoke all on public.payouts, public.payments from anon, authenticated;
grant select on public.payouts, public.payments to authenticated;

create policy "Admins and the shop's owner read payouts" on public.payouts
  for select to authenticated
  using ((select public.is_admin())
    or shop_id in (select id from public.shops where owner_id = (select auth.uid())));
create policy "Admins and the shop's owner read payments" on public.payments
  for select to authenticated
  using ((select public.is_admin())
    or shop_id in (select id from public.shops where owner_id = (select auth.uid())));

-- Lets customers see that a booking is paid without showing them the commission split.
alter table public.bookings add column paid_at timestamptz;

create function public.pay_booking(p_booking_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  commission constant numeric := 0.20;
begin
  update public.bookings
  set paid_at = now()
  where id = p_booking_id and customer_id = auth.uid()
    and status = 'reserved' and paid_at is null;
  if not found then
    raise exception 'This booking can''t be paid.' using errcode = 'BK004';
  end if;
  insert into public.payments (booking_id, shop_id, shop_name, stylist_name, service_name,
    method, gross_twd, platform_fee_twd, shop_cut_twd)
  select b.id, st.shop_id, b.shop_name, b.stylist_name, b.service_name, 'simulated', b.price_twd,
    round(b.price_twd * commission), b.price_twd - round(b.price_twd * commission)
  from public.bookings b
  join public.stylists st on st.id = b.stylist_id
  where b.id = p_booking_id and b.price_twd > 0;
  if not found then
    raise exception 'This booking can''t be paid.' using errcode = 'BK004';
  end if;
end;
$$;

-- As before, but a paid booking can't be cancelled, because there are no refunds yet.
create or replace function public.cancel_booking(p_booking_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.bookings
  set status = 'cancelled', cancelled_at = now()
  where id = p_booking_id and customer_id = auth.uid()
    and status = 'reserved' and starts_at > now() and paid_at is null;
  if not found then
    raise exception 'This booking can''t be cancelled.' using errcode = 'BK002';
  end if;
end;
$$;

-- Payments no payout covers yet, with the customer's email. Shops never get the email.
create function public.owed_payments()
returns table (id uuid, shop_id uuid, shop_name text, service_name text, customer_email text,
  gross_twd integer, platform_fee_twd integer, shop_cut_twd integer, paid_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;
  return query
    select p.id, p.shop_id, p.shop_name, p.service_name, u.email::text,
      p.gross_twd, p.platform_fee_twd, p.shop_cut_twd, p.paid_at
    from public.payments p
    left join public.bookings b on b.id = p.booking_id
    left join auth.users u on u.id = b.customer_id
    where p.payout_id is null
    order by p.paid_at;
end;
$$;

create function public.build_payout(p_payment_ids uuid[], p_note text default '')
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  target_shop uuid;
  new_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;
  -- Locked so that two admins can't put the same payment into two payouts.
  perform 1 from public.payments where id = any (p_payment_ids) order by id for update;
  if (select count(*) from public.payments where id = any (p_payment_ids) and payout_id is null)
      is distinct from (select count(distinct x) from unnest(p_payment_ids) x)
    or (select count(distinct shop_id) from public.payments where id = any (p_payment_ids)) <> 1
    or exists (select 1 from public.payments where id = any (p_payment_ids) and shop_id is null)
  then
    raise exception 'Choose unpaid items from one shop.' using errcode = 'PO001';
  end if;
  select shop_id into target_shop from public.payments where id = any (p_payment_ids) limit 1;

  insert into public.payouts (shop_id, shop_name, payment_count, gross_twd, platform_fee_twd,
    shop_cut_twd, bank_name, bank_code, account_name, account_number, note, created_by)
  select sh.id, sh.name, t.n, t.gross, t.fee, t.cut, d.bank_name, d.bank_code, d.account_name,
    d.account_number, trim(coalesce(p_note, '')), auth.uid()
  from public.shops sh
  join public.shop_payment_details d on d.shop_id = sh.id
  cross join (
    select count(*) n, sum(gross_twd) gross, sum(platform_fee_twd) fee, sum(shop_cut_twd) cut
    from public.payments where id = any (p_payment_ids)) t
  where sh.id = target_shop
  returning id into new_id;
  if new_id is null then
    raise exception 'The shop has no bank details.' using errcode = 'PO002';
  end if;
  update public.payments set payout_id = new_id where id = any (p_payment_ids);
  return new_id;
end;
$$;

-- Records a transfer the admin already made at the bank. It moves no money itself.
create function public.mark_payout_transferred(p_payout_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;
  update public.payouts set status = 'transferred', transferred_at = now()
  where id = p_payout_id and status = 'pending';
  if not found then
    raise exception 'This payout is already transferred.' using errcode = 'PO003';
  end if;
end;
$$;

revoke execute on function public.is_admin(), public.pay_booking(uuid), public.owed_payments(),
  public.build_payout(uuid[], text), public.mark_payout_transferred(uuid) from public, anon;
grant execute on function public.is_admin(), public.pay_booking(uuid), public.owed_payments(),
  public.build_payout(uuid[], text), public.mark_payout_transferred(uuid) to authenticated;
