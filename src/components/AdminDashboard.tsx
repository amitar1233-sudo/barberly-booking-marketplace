import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Landmark } from "lucide-react";
import { useState } from "react";

import { PayoutStatus } from "@/components/PayoutStatus";
import {
  buildPayout,
  describePayoutError,
  fetchOwedPayments,
  fetchPayouts,
  formatDate,
  markPayoutTransferred,
  totals,
  twd,
  type Payout,
} from "@/lib/payout";

function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="dash-error">
      {describePayoutError(error)}
    </p>
  );
}

export function AdminDashboard() {
  return (
    <main className="dash page-width">
      <span className="eyebrow">
        <Landmark size={15} /> PLATFORM ADMIN
      </span>
      <h1>Payouts</h1>
      <p className="dash-lead">
        把顧客已付款、尚未撥給店鋪的款項建立成撥款，到銀行完成轉帳後，再回來標記為
        Transferred。平台抽成 20%。
      </p>
      <OwedPool />
      <PayoutHistory />
    </main>
  );
}

function OwedPool() {
  const queryClient = useQueryClient();
  const [chosen, setChosen] = useState<string[]>([]);
  const owed = useQuery({ queryKey: ["owed-payments"], queryFn: fetchOwedPayments });
  const build = useMutation({
    mutationFn: buildPayout,
    onSuccess: () => setChosen([]),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["owed-payments"] }),
        queryClient.invalidateQueries({ queryKey: ["payouts"] }),
      ]),
  });

  const selected = owed.data?.filter(({ id }) => chosen.includes(id)) ?? [];
  const sum = totals(selected);
  // A payout is one bank transfer, so it can only hold one shop's payments.
  const shopId = selected[0]?.shop_id;

  return (
    <section className="payout-section">
      <h2>尚未撥款 / Owed pool</h2>
      {owed.isPending && <p className="dash-empty">載入中…</p>}
      <ErrorNote error={owed.error} />
      {owed.data?.length === 0 && (
        <p className="dash-card">目前沒有尚未撥款的款項 / Nothing owed right now.</p>
      )}
      {owed.data && owed.data.length > 0 && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const note = String(new FormData(e.currentTarget).get("note") ?? "").trim();
            build.mutate({ ids: selected.map(({ id }) => id), note });
          }}
        >
          <div className="dash-card payout-table">
            <table>
              <thead>
                <tr>
                  <th>選擇</th>
                  <th>Shop</th>
                  <th>Service</th>
                  <th>Customer</th>
                  <th>Paid</th>
                  <th className="amount">Gross</th>
                  <th className="amount">Platform (20%)</th>
                  <th className="amount">Shop cut</th>
                </tr>
              </thead>
              <tbody>
                {owed.data.map((payment) => (
                  <tr key={payment.id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={`選擇 ${payment.shop_name} ${payment.service_name}`}
                        checked={chosen.includes(payment.id)}
                        disabled={!payment.shop_id || (!!shopId && payment.shop_id !== shopId)}
                        onChange={(e) =>
                          setChosen(
                            e.target.checked
                              ? [...chosen, payment.id]
                              : chosen.filter((id) => id !== payment.id),
                          )
                        }
                      />
                    </td>
                    <td>
                      <strong>{payment.shop_name}</strong>
                    </td>
                    <td>{payment.service_name}</td>
                    <td>{payment.customer_email ?? "—"}</td>
                    <td>{formatDate(payment.paid_at)}</td>
                    <td className="amount">{twd(payment.gross_twd)}</td>
                    <td className="amount">{twd(payment.platform_fee_twd)}</td>
                    <td className="amount">
                      <strong>{twd(payment.shop_cut_twd)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="dash-card payout-build">
            <p>
              已選 <b>{selected.length}</b> 筆 · Gross <b>{twd(sum.gross)}</b> · Platform{" "}
              <b>{twd(sum.platform)}</b> · Shop <b>{twd(sum.shop)}</b>
            </p>
            <input
              name="note"
              aria-label="備註"
              placeholder="備註（選填，店鋪看得到）"
              maxLength={200}
            />
            <button
              type="submit"
              className="pill primary-pill"
              disabled={selected.length === 0 || build.isPending}
            >
              {build.isPending ? "建立中…" : "Build payout"}
            </button>
          </div>
        </form>
      )}
      <ErrorNote error={build.error} />
    </section>
  );
}

function PayoutHistory() {
  const queryClient = useQueryClient();
  const payouts = useQuery({ queryKey: ["payouts"], queryFn: fetchPayouts });
  const mark = useMutation({
    mutationFn: (payout: Payout) => markPayoutTransferred(payout.id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["payouts"] }),
  });

  return (
    <section className="payout-section">
      <h2>撥款紀錄 / Payout history</h2>
      {payouts.isPending && <p className="dash-empty">載入中…</p>}
      <ErrorNote error={payouts.error ?? mark.error} />
      {payouts.data?.length === 0 && <p className="dash-card">還沒有任何撥款紀錄。</p>}
      {payouts.data && payouts.data.length > 0 && (
        <div className="dash-card payout-table">
          <table>
            <thead>
              <tr>
                <th>Shop</th>
                <th>Created</th>
                <th className="amount">#</th>
                <th className="amount">Gross</th>
                <th className="amount">Platform (20%)</th>
                <th className="amount">Shop cut</th>
                <th>Bank account</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {payouts.data.map((payout) => (
                <tr key={payout.id}>
                  <td>
                    <strong>{payout.shop_name}</strong>
                    {payout.note && <small>{payout.note}</small>}
                  </td>
                  <td>{formatDate(payout.created_at)}</td>
                  <td className="amount">{payout.payment_count}</td>
                  <td className="amount">{twd(payout.gross_twd)}</td>
                  <td className="amount">{twd(payout.platform_fee_twd)}</td>
                  <td className="amount">
                    <strong>{twd(payout.shop_cut_twd)}</strong>
                  </td>
                  <td>
                    {payout.bank_name}（{payout.bank_code}）<small>{payout.account_name}</small>
                    <small>{payout.account_number}</small>
                  </td>
                  <td>
                    <PayoutStatus payout={payout} />
                  </td>
                  <td>
                    {payout.status === "pending" ? (
                      <button
                        type="button"
                        className="pill outline"
                        disabled={mark.isPending}
                        onClick={() => {
                          if (
                            window.confirm(
                              `確定已經把 ${twd(payout.shop_cut_twd)} 轉帳給「${payout.shop_name}」了嗎？標記後無法復原。`,
                            )
                          )
                            mark.mutate(payout);
                        }}
                      >
                        Mark transferred
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
