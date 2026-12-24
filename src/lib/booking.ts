import { FunctionsHttpError } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";
import type { Service, Slot, StylistInput } from "@/lib/shop";

export type Barber = StylistInput & {
  id: string;
  style_image_path: string;
  shops: { name: string; description: string; min_age: number; max_age: number };
  services: Service[];
};
export type Booking = {
  id: string;
  stylist_id: string | null;
  status: "reserved" | "cancelled";
  shop_name: string;
  stylist_name: string;
  service_name: string;
  price_twd: number;
  starts_at: string;
  ends_at: string;
  paid_at: string | null;
};

/** Turns booking errors that a customer can act on into plain words. */
export function describeBookingError(error: unknown): string {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  if (code === "23505") return "這個時段剛被其他人預約了，請改選其他時段。";
  if (code === "BK001") return "這個服務和時段目前無法預約，請重新選擇。";
  if (code === "BK002") return "這筆預約已經開始、已付款或已取消，無法再取消。";
  if (code === "BK004") return "這筆預約無法付款，可能已經付款或已取消。";
  if (code === "PAY_SETUP") return "線上付款尚未設定完成，請稍後再試。";
  if (code === "PAY_STRIPE") return "暫時無法連上 Stripe，請稍後再試。";
  if (code === "PAY_SESSION") return "找不到這筆付款。";
  return message ?? "發生錯誤，請再試一次。";
}

export async function fetchBarbers(): Promise<Barber[]> {
  const { data, error } = await supabase
    .from("stylists")
    .select(
      `id, name, specialty, bio, style_name, style_image_path,
       shops (name, description, min_age, max_age),
       services (id, name, description, price_twd, duration_minutes)`,
    )
    .order("created_at")
    .order("created_at", { referencedTable: "services" });
  if (error) throw error;
  return data as unknown as Barber[];
}

/** Future slots that nobody holds. A cancelled booking puts its slot back in this list. */
export async function fetchOpenSlots(stylistId: string): Promise<Slot[]> {
  const { data, error } = await supabase.rpc("open_slots", { p_stylist_id: stylistId });
  if (error) throw error;
  return data as Slot[];
}

/** The signed-in customer's bookings, newest first. */
export async function fetchBookings(customerId: string): Promise<Booking[]> {
  const { data, error } = await supabase
    .from("bookings")
    .select(
      "id, stylist_id, status, shop_name, stylist_name, service_name, price_twd, starts_at, ends_at, paid_at",
    )
    .eq("customer_id", customerId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data as Booking[];
}

export async function bookSlot({ slotId, serviceId }: { slotId: string; serviceId: string }) {
  const { error } = await supabase.rpc("book_slot", {
    p_slot_id: slotId,
    p_service_id: serviceId,
  });
  if (error) throw error;
}

export async function cancelBooking(id: string) {
  const { error } = await supabase.rpc("cancel_booking", { p_booking_id: id });
  if (error) throw error;
}

async function invoke<T>(name: string, body: object): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  // The functions answer a failure with { code }, which describeBookingError explains.
  if (error instanceof FunctionsHttpError) throw await error.context.json().catch(() => error);
  if (error) throw error;
  return data as T;
}

/** Opens a Stripe Checkout for the booking and returns its address. Test mode: no real charge. */
export async function startCheckout(id: string): Promise<string> {
  const { url } = await invoke<{ url: string }>("create-checkout", { booking_id: id });
  return url;
}

export type PaymentResult = "paid" | "unpaid" | "refunded" | "ignored";

/** Has the server ask Stripe about a checkout the customer just came back from. */
export async function confirmPayment(sessionId: string): Promise<PaymentResult> {
  const { status } = await invoke<{ status: PaymentResult }>("confirm-payment", {
    session_id: sessionId,
  });
  return status;
}
