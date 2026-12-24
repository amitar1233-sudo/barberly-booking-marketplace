import { useQuery } from "@tanstack/react-query";

import { twd } from "@/lib/payout";
import { describeError, fetchShopBookings, formatSlot, type ShopBooking } from "@/lib/shop";

export function ShopBookings({ ownerId }: { ownerId: string }) {
  const bookings = useQuery({
    queryKey: ["shop-bookings", ownerId],
    queryFn: fetchShopBookings,
  });
  if (bookings.isPending) return <p className="dash-empty">載入中…</p>;
  if (bookings.error)
    return (
      <p role="alert" className="dash-error">
        {describeError(bookings.error)}
      </p>
    );

  const isUpcoming = (booking: ShopBooking) =>
    booking.status === "reserved" && Date.parse(booking.ends_at) > Date.now();
  const upcoming = bookings.data.filter(isUpcoming);
  const rest = bookings.data.filter((booking) => !isUpcoming(booking)).reverse();
  return (
    <>
      <h2>預約紀錄</h2>
      <p className="dash-lead">顧客預約、取消或付款後，會顯示在這裡。</p>
      <BookingTable title="即將到來" empty="目前沒有即將到來的預約。" bookings={upcoming} />
      <BookingTable title="過去與已取消" empty="還沒有過去的預約。" bookings={rest} />
    </>
  );
}

type TableProps = { title: string; empty: string; bookings: ShopBooking[] };

function BookingTable({ title, empty, bookings }: TableProps) {
  return (
    <section className="payout-section">
      <h2>{title}</h2>
      {bookings.length === 0 ? (
        <p className="dash-card">{empty}</p>
      ) : (
        <div className="dash-card payout-table">
          <table>
            <thead>
              <tr>
                <th>時間</th>
                <th>顧客</th>
                <th>服務</th>
                <th>理髮師</th>
                <th className="amount">價格</th>
                <th>狀態</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((booking) => {
                const { day, time } = formatSlot(booking);
                return (
                  <tr key={booking.id}>
                    <td>
                      <strong>{day}</strong>
                      <small>{time}</small>
                    </td>
                    <td>{booking.customer}</td>
                    <td>{booking.service_name}</td>
                    <td>{booking.stylist_name}</td>
                    <td className="amount">{twd(booking.price_twd)}</td>
                    <td>
                      <span className={`payout-status ${booking.paid_at ? "transferred" : ""}`}>
                        {booking.status === "cancelled"
                          ? "已取消"
                          : booking.paid_at
                            ? "已付款"
                            : "未付款"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
