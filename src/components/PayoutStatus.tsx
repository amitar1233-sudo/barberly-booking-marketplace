import { formatDate, type Payout } from "@/lib/payout";

export function PayoutStatus({ payout }: { payout: Payout }) {
  return (
    <span className={`payout-status ${payout.status}`}>
      {payout.transferred_at
        ? `已轉帳 / Transferred · ${formatDate(payout.transferred_at)}`
        : "待轉帳 / Pending"}
    </span>
  );
}
