// Records a finished Stripe Checkout. Called by Stripe's webhook, and by the browser when the
// customer comes back, whichever is first.
//
// Neither caller is trusted: only the session id is read from the request, and whether it was
// paid, for which booking and how much is then asked from Stripe itself. That is why there is
// no webhook signature to check.
import { withSupabase } from "npm:@supabase/server@1.10.0";
import Stripe from "npm:stripe@23.4.0";

const fail = (code: string, status: number) => Response.json({ code }, { status });

export default {
  fetch: withSupabase({ auth: "none" }, async (req, ctx) => {
    const key = Deno.env.get("STRIPE_SECRET_KEY")?.trim() ?? "";
    if (!/^(sk|rk)_test_/.test(key)) return fail("PAY_SETUP", 503);

    const body = await req.json().catch(() => null);
    const id = body?.session_id ?? body?.data?.object?.id;
    if (typeof id !== "string" || !/^cs_test_\w+$/.test(id)) return fail("PAY_SESSION", 400);

    try {
      const stripe = new Stripe(key);
      const session = await stripe.checkout.sessions.retrieve(id);
      // The Stripe account may also serve other apps. Leave their payments alone.
      const bookingId = session.metadata?.barberly_booking_id;
      if (!bookingId) return Response.json({ status: "ignored" });
      if (session.payment_status !== "paid") return Response.json({ status: "unpaid" });

      const { data: outcome, error } = await ctx.supabaseAdmin.rpc("record_stripe_payment", {
        p_booking_id: bookingId,
        p_session_id: session.id,
        p_amount_twd: session.currency === "twd" ? session.amount_total! / 100 : 0,
      });
      if (error) throw error;
      if (outcome === "paid") return Response.json({ status: "paid" });

      const payment = session.payment_intent as string;
      await stripe.refunds
        .create({ payment_intent: payment }, { idempotencyKey: `refund-${payment}` })
        .catch((e) => {
          if (e.code !== "charge_already_refunded") throw e;
        });
      return Response.json({ status: "refunded" });
    } catch (e) {
      // A 5xx makes Stripe send the webhook again later.
      console.error("Confirming failed:", (e as Error).message);
      return fail("PAY_STRIPE", 502);
    }
  }),
};
