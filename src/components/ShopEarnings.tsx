import { useQuery } from "@tanstack/react-query";

import { PayoutStatus } from "@/components/PayoutStatus";
import { describePayoutError, fetchEarnings, formatDate, totals, twd } from "@/lib/payout";

export function ShopEarnings({ shopId }: { shopId: string }) {
  const earnings = useQuery({
    queryKey: ["earnings", shopId],
    queryFn: () => fetchEarnings(shopId),
  });
  if (earnings.isPending) return <p className="dash-empty">載入中…</p>;
  if (earnings.error)
    return (
      <p role="alert" className="dash-error">
        {describePayoutError(earnings.error)}
      </p>
    );

  const { owed, payouts } = earnings.data;
  const cut = (status: string) => totals(payouts.filter((p) => p.status === status)).shop;
  const cards = [
    { label: "尚未撥款 / Owed", amount: totals(owed).shop },
    { label: "撥款處理中 / In a pending payout", amount: cut("pending") },
    { label: "已匯入銀行帳戶 / Transferred to you", amount: cut("transferred") },
  ];

  return (
    <>
      <h2>Earnings</h2>
      <p className="dash-lead">顧客付款後，平台抽成 20%，其餘 80% 分批匯入您的銀行帳戶。</p>
      <dl className="earning-cards">
        {cards.map(({ label, amount }) => (
          <div key={label} className="dash-card">
            <dt>{label}</dt>
            <dd>{twd(amount)}</dd>
          </div>
        ))}
      </dl>
      <section className="payout-section">
        <h2>尚未撥款 / Owed</h2>
        {owed.length === 0 ? (
          <p className="dash-card">目前沒有尚未撥款的款項 / Nothing owed right now.</p>
        ) : (
          <div className="dash-card payout-table">
            <table>
              <thead>
                <tr>
                  <th>Paid</th>
                  <th>Service</th>
                  <th className="amount">Gross</th>
                  <th className="amount">Platform (20%)</th>
                  <th className="amount">Your cut</th>
                </tr>
              </thead>
              <tbody>
                {owed.map((payment) => (
                  <tr key={payment.id}>
                    <td>{formatDate(payment.paid_at)}</td>
                    <td>{payment.service_name}</td>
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
        )}
      </section>
      <section className="payout-section">
        <h2>已納入撥款 / In a payout</h2>
        {payouts.length === 0 ? (
          <p className="dash-card">還沒有任何撥款紀錄。</p>
        ) : (
          <div className="dash-card payout-table">
            <table>
              <thead>
                <tr>
                  <th>Created</th>
                  <th className="amount">Bookings</th>
                  <th className="amount">Gross</th>
                  <th className="amount">Platform (20%)</th>
                  <th className="amount">Your cut</th>
                  <th>Bank account</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {payouts.map((payout) => (
                  <tr key={payout.id}>
                    <td>
                      {formatDate(payout.created_at)}
                      {payout.note && <small>{payout.note}</small>}
                    </td>
                    <td className="amount">{payout.payment_count}</td>
                    <td className="amount">{twd(payout.gross_twd)}</td>
                    <td className="amount">{twd(payout.platform_fee_twd)}</td>
                    <td className="amount">
                      <strong>{twd(payout.shop_cut_twd)}</strong>
                    </td>
                    <td>
                      {payout.bank_name}（{payout.bank_code}）<small>{payout.account_number}</small>
                    </td>
                    <td>
                      <PayoutStatus payout={payout} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
