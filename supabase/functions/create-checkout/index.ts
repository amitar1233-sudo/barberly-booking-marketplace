// Opens a Stripe Checkout page for one of the caller's own unpaid bookings.
import { withSupabase } from "npm:@supabase/server@1.10.0";
import Stripe from "npm:stripe@23.4.0";

const SITES = [
  "https://barber.amitar1.com",
  "https://barberly-booking-marketplace-iota.vercel.app",
];
const isAllowed = (origin: string) =>
  SITES.includes(origin) || /^http:\/\/localhost:\d+$/.test(origin);

const fail = (code: string, status: number) => Response.json({ code }, { status });

export default {
  fetch: withSupabase({ auth: "user" }, async (req, ctx) => {
    const key = Deno.env.get("STRIPE_SECRET_KEY")?.trim() ?? "";
    // Test mode only. Taking real money needs more than a different key, so refuse live ones.
    if (!/^(sk|rk)_test_/.test(key)) return fail("PAY_SETUP", 503);

    const { booking_id } = await req.json().catch(() => ({}));
    const { data: booking, error } = await ctx.supabase
      .from("bookings")
      .select("id, service_name, stylist_name, shop_name, price_twd")
      .eq("id", booking_id)
      .eq("customer_id", ctx.userClaims!.id)
      .eq("status", "reserved")
      .is("paid_at", null)
      .gt("price_twd", 0)
      .maybeSingle();
    if (error || !booking) return fail("BK004", 400);

    const origin = req.headers.get("origin") ?? "";
    const page = `${isAllowed(origin) ? origin : SITES[0]}/barbers?tab=bookings`;
    try {
      const session = await new Stripe(key).checkout.sessions.create({
        mode: "payment",
        locale: "zh-TW",
        // Cards settle at once, so a completed checkout is a paid one.
        allowed_payment_method_types: ["card"],
        adaptive_pricing: { enabled: false },
        // Link asks for a phone number, which nobody needs for a test payment.
        wallet_options: { link: { display: "never" } },
        customer_email: ctx.userClaims!.email,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "twd",
              unit_amount: booking.price_twd * 100, // Stripe counts TWD in cents
              product_data: {
                name: booking.service_name,
                description: `${booking.stylist_name} · ${booking.shop_name}`,
              },
            },
          },
        ],
        metadata: { barberly_booking_id: booking.id },
        expires_at: Math.floor(Date.now() / 1000) + 35 * 60, // Stripe's minimum is 30 minutes
        success_url: `${page}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: page,
      });
      return Response.json({ url: session.url });
    } catch (e) {
      console.error("Checkout failed:", (e as Error).message);
      return fail("PAY_STRIPE", 502);
    }
  }),
};
