-- Customers could mark their own booking as paid with this. Only Stripe can now.
drop function public.pay_booking(uuid);
