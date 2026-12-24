import { supabase } from "@/integrations/supabase/client";

const STYLE_BUCKET = "style-images";
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

export type PaymentDetails = {
  bank_name: string;
  bank_code: string;
  branch_name: string;
  account_name: string;
  account_number: string;
};
export type ShopInput = { name: string; description: string; min_age: number; max_age: number };
export type ServiceInput = {
  name: string;
  description: string;
  price_twd: number;
  duration_minutes: number;
};
export type Service = ServiceInput & { id: string };
export type Slot = { id: string; starts_at: string; ends_at: string };
export type StylistInput = { name: string; specialty: string; bio: string; style_name: string };
export type Stylist = StylistInput & {
  id: string;
  style_image_path: string;
  services: Service[];
  stylist_slots: Slot[];
};
export type Shop = ShopInput & {
  id: string;
  shop_payment_details: PaymentDetails | null;
  stylists: Stylist[];
};

/** Turns database errors that a barber can act on into plain words. */
export function describeError(error: unknown): string {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  if (code === "23P01") return "這個時段和已有的時段重疊，請改選其他時間。";
  if (code === "BK003") return "已有顧客預約這個時段，無法移除。";
  if (code === "23514") return "有欄位的內容不符合格式，請檢查後再試一次。";
  return message ?? "發生錯誤，請再試一次。";
}

/** The signed-in owner's shop with everything in it, or null before it is created. */
export async function fetchShop(ownerId: string): Promise<Shop | null> {
  const { data, error } = await supabase
    .from("shops")
    .select(
      `id, name, description, min_age, max_age,
       shop_payment_details (bank_name, bank_code, branch_name, account_name, account_number),
       stylists (id, name, specialty, bio, style_name, style_image_path,
         services (id, name, description, price_twd, duration_minutes),
         stylist_slots (id, starts_at, ends_at))`,
    )
    .eq("owner_id", ownerId)
    .order("created_at", { referencedTable: "stylists" })
    .order("created_at", { referencedTable: "stylists.services" })
    .order("starts_at", { referencedTable: "stylists.stylist_slots" })
    .maybeSingle();
  if (error) throw error;
  return data as unknown as Shop | null;
}

export async function saveShop(ownerId: string, shop: ShopInput, payment: PaymentDetails) {
  const { data, error } = await supabase
    .from("shops")
    .upsert({ ...shop, owner_id: ownerId }, { onConflict: "owner_id" })
    .select("id")
    .single();
  if (error) throw error;
  const saved = await supabase
    .from("shop_payment_details")
    .upsert({ ...payment, shop_id: data.id, updated_at: new Date().toISOString() });
  if (saved.error) throw saved.error;
}

export function styleImageUrl(path: string) {
  return supabase.storage.from(STYLE_BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function addStylist(
  ownerId: string,
  shopId: string,
  stylist: StylistInput,
  image: File,
) {
  const extension = image.type.split("/")[1];
  const path = `${ownerId}/${crypto.randomUUID()}.${extension}`;
  const bucket = supabase.storage.from(STYLE_BUCKET);
  const uploaded = await bucket.upload(path, image, { contentType: image.type });
  if (uploaded.error) throw uploaded.error;
  const { error } = await supabase
    .from("stylists")
    .insert({ ...stylist, shop_id: shopId, style_image_path: path });
  if (error) {
    await bucket.remove([path]); // don't leave a photo behind that no stylist uses
    throw error;
  }
}

export async function removeStylist(stylist: Pick<Stylist, "id" | "style_image_path">) {
  const { error } = await supabase.from("stylists").delete().eq("id", stylist.id);
  if (error) throw error;
  await supabase.storage.from(STYLE_BUCKET).remove([stylist.style_image_path]);
}

export async function addService(stylistId: string, service: ServiceInput) {
  const { error } = await supabase.from("services").insert({ ...service, stylist_id: stylistId });
  if (error) throw error;
}

export async function removeService(id: string) {
  const { error } = await supabase.from("services").delete().eq("id", id);
  if (error) throw error;
}

export async function addSlot(stylistId: string, startsAt: Date, endsAt: Date) {
  const { error } = await supabase.from("stylist_slots").insert({
    stylist_id: stylistId,
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
  });
  if (error) throw error;
}

export async function removeSlot(id: string) {
  const { error } = await supabase.from("stylist_slots").delete().eq("id", id);
  if (error) throw error;
}

export type ShopBooking = {
  id: string;
  status: "reserved" | "cancelled";
  customer: string;
  stylist_name: string;
  service_name: string;
  price_twd: number;
  starts_at: string;
  ends_at: string;
  paid_at: string | null;
};

/** Every booking at the signed-in owner's shop, earliest first. Customer emails are masked. */
export async function fetchShopBookings(): Promise<ShopBooking[]> {
  const { data, error } = await supabase.rpc("shop_bookings");
  if (error) throw error;
  return data as ShopBooking[];
}

const dayFormat = new Intl.DateTimeFormat("zh-TW", {
  month: "long",
  day: "numeric",
  weekday: "short",
});
const timeFormat = new Intl.DateTimeFormat("zh-TW", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function formatSlot(slot: Pick<Slot, "starts_at" | "ends_at">) {
  const start = new Date(slot.starts_at);
  const end = new Date(slot.ends_at);
  return {
    day: dayFormat.format(start),
    time: `${timeFormat.format(start)} – ${timeFormat.format(end)}`,
  };
}
