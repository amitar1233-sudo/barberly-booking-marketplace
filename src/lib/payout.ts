import { supabase } from "@/integrations/supabase/client";

export type OwedPayment = {
  id: string;
  shop_id: string | null;
  shop_name: string;
  service_name: string;
  customer_email: string | null;
  gross_twd: number;
  platform_fee_twd: number;
  shop_cut_twd: number;
  paid_at: string;
};
export type Payout = {
  id: string;
  shop_name: string;
  status: "pending" | "transferred";
  payment_count: number;
  gross_twd: number;
  platform_fee_twd: number;
  shop_cut_twd: number;
  bank_name: string;
  bank_code: string;
  account_name: string;
  account_number: string;
  note: string;
  created_at: string;
  transferred_at: string | null;
};
export type ShopPayment = Omit<OwedPayment, "shop_id" | "shop_name" | "customer_email">;
export type Earnings = { owed: ShopPayment[]; payouts: Payout[] };

const PAYOUT_COLUMNS = `id, shop_name, status, payment_count, gross_twd, platform_fee_twd,
  shop_cut_twd, bank_name, bank_code, account_name, account_number, note, created_at, transferred_at`;

/** Turns payout errors that an admin can act on into plain words. */
export function describePayoutError(error: unknown): string {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  if (code === "PO001") return "請選擇同一家店鋪、尚未撥款的款項。";
  if (code === "PO002") return "這家店鋪還沒有填寫收款資訊，無法撥款。";
  if (code === "PO003") return "這筆撥款已經標記為 Transferred。";
  return message ?? "發生錯誤，請再試一次。";
}

/** Only picks the view. The database checks the admins table again on every read and change. */
export async function fetchIsAdmin(): Promise<boolean> {
  const { data, error } = await supabase.rpc("is_admin");
  if (error) throw error;
  return data === true;
}

export async function fetchOwedPayments(): Promise<OwedPayment[]> {
  const { data, error } = await supabase.rpc("owed_payments");
  if (error) throw error;
  return data as OwedPayment[];
}

/** Every payout the caller may see: all of them for an admin. Newest first. */
export async function fetchPayouts(): Promise<Payout[]> {
  const { data, error } = await supabase
    .from("payouts")
    .select(PAYOUT_COLUMNS)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data as Payout[];
}

export async function buildPayout({ ids, note }: { ids: string[]; note: string }) {
  const { error } = await supabase.rpc("build_payout", { p_payment_ids: ids, p_note: note });
  if (error) throw error;
}

export async function markPayoutTransferred(id: string) {
  const { error } = await supabase.rpc("mark_payout_transferred", { p_payout_id: id });
  if (error) throw error;
}

export async function fetchEarnings(shopId: string): Promise<Earnings> {
  const [owed, payouts] = await Promise.all([
    supabase
      .from("payments")
      .select("id, service_name, gross_twd, platform_fee_twd, shop_cut_twd, paid_at")
      .eq("shop_id", shopId)
      .is("payout_id", null)
      .order("paid_at"),
    supabase
      .from("payouts")
      .select(PAYOUT_COLUMNS)
      .eq("shop_id", shopId)
      .order("created_at", { ascending: false }),
  ]);
  if (owed.error) throw owed.error;
  if (payouts.error) throw payouts.error;
  return { owed: owed.data as ShopPayment[], payouts: payouts.data as Payout[] };
}

type Split = Pick<OwedPayment, "gross_twd" | "platform_fee_twd" | "shop_cut_twd">;

export function totals(items: Split[]) {
  return items.reduce(
    (sum, item) => ({
      gross: sum.gross + item.gross_twd,
      platform: sum.platform + item.platform_fee_twd,
      shop: sum.shop + item.shop_cut_twd,
    }),
    { gross: 0, platform: 0, shop: 0 },
  );
}

export const twd = (amount: number) => `${amount.toLocaleString("en-US")} TWD`;

const dateFormat = new Intl.DateTimeFormat("zh-TW", {
  year: "numeric",
  month: "numeric",
  day: "numeric",
});
export const formatDate = (iso: string) => dateFormat.format(new Date(iso));
