-- Stripe payments, and a list of bookings for the shop.

alter table public.payments
  drop constraint payments_method_check,
  add constraint payments_method_check check (method in ('simulated', 'stripe')),
  add column stripe_session_id text unique,
  add constraint payments_stripe_session_check
    check ((method = 'stripe') = (stripe_session_id is not null));

-- Records a payment that Stripe has confirmed. Only the confirm-payment Edge Function may call
-- it. Safe to repeat for the same session. Returns 'refund' when the money can't be used:
-- the booking was cancelled or already paid while the customer was at the checkout.
create function public.record_stripe_payment(
  p_booking_id uuid, p_session_id text, p_amount_twd integer)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  commission constant numeric := 0.20;
  target public.bookings;
begin
  -- Locked so that a repeat of this call, or a cancellation, waits its turn.
  select * into target from public.bookings where id = p_booking_id for update;
  if exists (select 1 from public.payments where stripe_session_id = p_session_id) then
    return 'paid';
  end if;
  if target.id is null or target.status <> 'reserved' or target.paid_at is not null
    or target.price_twd <> p_amount_twd then
    return 'refund';
  end if;
  insert into public.payments (booking_id, shop_id, shop_name, stylist_name, service_name,
    method, stripe_session_id, gross_twd, platform_fee_twd, shop_cut_twd)
  select target.id, st.shop_id, target.shop_name, target.stylist_name, target.service_name,
    'stripe', p_session_id, target.price_twd, round(target.price_twd * commission),
    target.price_twd - round(target.price_twd * commission)
  from public.stylists st
  where st.id = target.stylist_id;
  if not found then
    return 'refund';
  end if;
  update public.bookings set paid_at = now() where id = target.id;
  return 'paid';
end;
$$;
revoke execute on function public.record_stripe_payment(uuid, text, integer)
  from public, anon, authenticated;
grant execute on function public.record_stripe_payment(uuid, text, integer) to service_role;

-- Bookings at the caller's own shop. The customer's email is masked: enough to recognise
-- someone at the counter, without handing their address to the shop.
create function public.shop_bookings()
returns table (id uuid, status public.booking_status, customer text, stylist_name text,
  service_name text, price_twd integer, starts_at timestamptz, ends_at timestamptz,
  paid_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select b.id, b.status,
    left(split_part(u.email, '@', 1), 3) || '***@' || split_part(u.email, '@', 2),
    b.stylist_name, b.service_name, b.price_twd, b.starts_at, b.ends_at, b.paid_at
  from public.bookings b
  join public.stylists st on st.id = b.stylist_id
  join public.shops sh on sh.id = st.shop_id
  join auth.users u on u.id = b.customer_id
  where sh.owner_id = (select auth.uid())
  order by b.starts_at;
$$;
revoke execute on function public.shop_bookings() from public, anon;
grant execute on function public.shop_bookings() to authenticated;
