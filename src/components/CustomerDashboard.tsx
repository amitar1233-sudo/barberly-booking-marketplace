import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, Clock, Scissors, Store } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import {
  bookSlot,
  cancelBooking,
  confirmPayment,
  describeBookingError,
  fetchBarbers,
  fetchBookings,
  fetchOpenSlots,
  startCheckout,
  type Barber,
  type Booking,
  type PaymentResult,
} from "@/lib/booking";
import { formatSlot, styleImageUrl } from "@/lib/shop";

const price = (twd: number) => `NT$${twd.toLocaleString("en-US")}`;

function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="dash-error">
      {describeBookingError(error)}
    </p>
  );
}

export function CustomerDashboard({ customerId }: { customerId: string }) {
  const [params] = useSearchParams();
  const barberId = params.get("barber");
  const showBookings = params.get("tab") === "bookings";

  return (
    <main className="dash page-width">
      <span className="eyebrow">
        <Scissors size={15} /> YOUR BARBERLY
      </span>
      <h1>{showBookings ? "My Bookings" : "找到您的理髮師"}</h1>
      <nav className="dash-tabs" aria-label="顧客選單">
        <Link
          to="/barbers"
          className={showBookings ? "" : "active"}
          aria-current={showBookings ? undefined : "page"}
        >
          找理髮師
        </Link>
        <Link
          to="/barbers?tab=bookings"
          className={showBookings ? "active" : ""}
          aria-current={showBookings ? "page" : undefined}
        >
          My Bookings
        </Link>
      </nav>
      {showBookings ? (
        <MyBookings customerId={customerId} />
      ) : (
        <Barbers customerId={customerId} barberId={barberId} />
      )}
    </main>
  );
}

function Barbers({ customerId, barberId }: { customerId: string; barberId: string | null }) {
  const barbers = useQuery({ queryKey: ["barbers"], queryFn: fetchBarbers });
  if (barbers.isPending) return <p className="dash-empty">載入中…</p>;
  if (barbers.error) return <ErrorNote error={barbers.error} />;

  if (barberId) {
    const barber = barbers.data.find(({ id }) => id === barberId);
    return (
      <>
        <Link to="/barbers" className="back-link book-back">
          <ArrowLeft size={16} /> 所有理髮師
        </Link>
        {barber ? (
          <BarberProfile key={barber.id} barber={barber} customerId={customerId} />
        ) : (
          <p className="dash-empty">找不到這位理髮師。</p>
        )}
      </>
    );
  }
  if (barbers.data.length === 0) return <p className="dash-empty">目前還沒有理髮師上架。</p>;
  return (
    <div className="barber-grid">
      {barbers.data.map((barber) => (
        <Link
          key={barber.id}
          to={`/barbers?barber=${barber.id}`}
          className="barber-card"
          aria-label={`查看 ${barber.name}`}
        >
          <div className="card-photo">
            <img src={styleImageUrl(barber.style_image_path)} alt={barber.style_name} />
          </div>
          <div className="card-body book-card">
            <h3>{barber.name}</h3>
            <p>{barber.shops.name}</p>
            <span className="barber-tag">{barber.specialty}</span>
            {barber.services.length > 0 && (
              <p>{price(Math.min(...barber.services.map((s) => s.price_twd)))} 起</p>
            )}
          </div>
        </Link>
      ))}
    </div>
  );
}

function BarberProfile({ barber, customerId }: { barber: Barber; customerId: string }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [serviceId, setServiceId] = useState("");
  const [slotId, setSlotId] = useState("");
  const slots = useQuery({
    queryKey: ["open-slots", barber.id],
    queryFn: () => fetchOpenSlots(barber.id),
    gcTime: 0, // never open the page on an old list: slots come and go as people book and cancel
  });
  const book = useMutation({
    mutationFn: bookSlot,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["bookings", customerId] });
      navigate("/barbers?tab=bookings");
    },
    // Reload after a failure too: the slot may have just been taken.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["open-slots", barber.id] }),
  });

  const service = barber.services.find(({ id }) => id === serviceId);
  const fits = (slot: { starts_at: string; ends_at: string }) =>
    !service ||
    Date.parse(slot.ends_at) - Date.parse(slot.starts_at) >= service.duration_minutes * 60_000;
  const slot = slots.data?.find(({ id }) => id === slotId);
  const ready = service && slot && fits(slot);

  return (
    <>
      <article className="dash-card stylist">
        <figure>
          <img src={styleImageUrl(barber.style_image_path)} alt={barber.style_name} />
          <figcaption>髮型風格：{barber.style_name}</figcaption>
        </figure>
        <div>
          <span className="eyebrow">STYLIST</span>
          <h2>{barber.name}</h2>
          <span className="barber-tag">{barber.specialty}</span>
          {barber.bio && <p className="stylist-bio">{barber.bio}</p>}
          <p className="dash-hint">
            <Store size={13} /> {barber.shops.name} · 主要服務 {barber.shops.min_age}–
            {barber.shops.max_age} 歲
          </p>
        </div>
      </article>
      <form
        className="dash-grid"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) book.mutate({ slotId, serviceId });
        }}
      >
        <fieldset className="dash-card book-options">
          <legend>
            <Scissors size={20} /> 選擇服務
          </legend>
          {barber.services.length === 0 && <p className="dash-empty">目前沒有服務項目。</p>}
          {barber.services.map((item) => (
            <label key={item.id}>
              <input
                type="radio"
                name="service"
                checked={serviceId === item.id}
                onChange={() => setServiceId(item.id)}
              />
              <span>
                <strong>{item.name}</strong>
                {item.description && <small>{item.description}</small>}
                <small>
                  <Clock size={12} /> {item.duration_minutes} 分鐘
                </small>
              </span>
              <b>{price(item.price_twd)}</b>
            </label>
          ))}
        </fieldset>
        <fieldset className="dash-card book-options">
          <legend>
            <CalendarDays size={20} /> 選擇時段
          </legend>
          {slots.isPending && <p className="dash-empty">載入中…</p>}
          <ErrorNote error={slots.error} />
          {slots.data?.length === 0 && <p className="dash-empty">目前沒有可預約的時段。</p>}
          {slots.data?.map((item) => {
            const { day, time } = formatSlot(item);
            return (
              <label key={item.id}>
                <input
                  type="radio"
                  name="slot"
                  checked={slotId === item.id}
                  disabled={!fits(item)}
                  onChange={() => setSlotId(item.id)}
                />
                <span>
                  <strong>{day}</strong>
                  {!fits(item) && <small>時間不夠做這個服務</small>}
                </span>
                <b>{time}</b>
              </label>
            );
          })}
        </fieldset>
        <div className="dash-actions">
          <button type="submit" className="pill primary-pill" disabled={!ready || book.isPending}>
            {book.isPending ? "預約中…" : "確認預約"}
          </button>
          {!ready && <span>請選擇一個服務和一個時段。</span>}
          <ErrorNote error={book.error} />
        </div>
      </form>
    </>
  );
}

const payable = (booking: Booking) =>
  booking.status === "reserved" && !booking.paid_at && booking.price_twd > 0;

const paymentMessages: Record<PaymentResult, string> = {
  paid: "付款完成，謝謝您！",
  unpaid: "這筆付款還沒有完成，請再試一次。",
  refunded: "這筆預約已取消或先前已付款，剛才的款項已全額退回。",
  ignored: "找不到這筆付款。",
};

/** Shown when Stripe sends the customer back. The server decides whether it was paid. */
function PaymentReturn({ sessionId, customerId }: { sessionId: string; customerId: string }) {
  const queryClient = useQueryClient();
  const result = useQuery({
    queryKey: ["payment", sessionId],
    queryFn: async () => {
      const status = await confirmPayment(sessionId);
      await queryClient.invalidateQueries({ queryKey: ["bookings", customerId] });
      return status;
    },
    staleTime: Infinity,
  });
  if (result.error) return <ErrorNote error={result.error} />;
  return (
    <p role="status" className="dash-card payment-note">
      {result.data ? paymentMessages[result.data] : "正在向 Stripe 確認付款…"}
    </p>
  );
}

function MyBookings({ customerId }: { customerId: string }) {
  const [params] = useSearchParams();
  const sessionId = params.get("session_id");
  const queryClient = useQueryClient();
  const bookings = useQuery({
    queryKey: ["bookings", customerId],
    queryFn: () => fetchBookings(customerId),
  });
  const cancel = useMutation({
    mutationFn: (booking: Booking) => cancelBooking(booking.id),
    onSettled: (_data, _error, booking) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: ["bookings", customerId] }),
        queryClient.invalidateQueries({ queryKey: ["open-slots", booking.stylist_id] }),
      ]),
  });

  const pay = useMutation({
    mutationFn: (booking: Booking) => startCheckout(booking.id),
    onSuccess: (url) => window.location.assign(url),
    onError: () => queryClient.invalidateQueries({ queryKey: ["bookings", customerId] }),
  });

  if (bookings.isPending) return <p className="dash-empty">載入中…</p>;
  if (bookings.error) return <ErrorNote error={bookings.error} />;
  return (
    <>
      {sessionId && <PaymentReturn key={sessionId} sessionId={sessionId} customerId={customerId} />}
      <ErrorNote error={cancel.error ?? pay.error} />
      {bookings.data.some(payable) && (
        <p className="dash-card payment-note">
          目前是 Stripe 測試模式，不會真的扣款。付款時請用測試卡 <b>4242 4242 4242 4242</b>
          ，到期日填任一未來月份，安全碼填任意三碼。請勿輸入真實卡號。
        </p>
      )}
      {bookings.data.length === 0 && <p className="dash-empty">您還沒有任何預約。</p>}
      <ul className="booking-list">
        {bookings.data.map((booking) => {
          const { day, time } = formatSlot(booking);
          const unpaid = booking.status === "reserved" && !booking.paid_at;
          const cancellable = unpaid && Date.parse(booking.starts_at) > Date.now();
          return (
            <li key={booking.id} className={`dash-card booking ${booking.status}`}>
              <div>
                <span className="booking-status">{booking.status.toUpperCase()}</span>
                {booking.paid_at && <span className="booking-paid">PAID</span>}
                <h2>{booking.service_name}</h2>
                <p>
                  {booking.stylist_name} · {booking.shop_name}
                </p>
                <p>
                  <CalendarDays size={15} /> {day} {time}
                </p>
              </div>
              <div className="booking-side">
                <b>{price(booking.price_twd)}</b>
                {payable(booking) && (
                  <button
                    type="button"
                    className="pill primary-pill"
                    disabled={pay.isPending || cancel.isPending}
                    onClick={() => {
                      if (window.confirm("付款後無法取消預約。要前往 Stripe 付款嗎？"))
                        pay.mutate(booking);
                    }}
                  >
                    {pay.isPending && pay.variables.id === booking.id ? "前往付款…" : "線上付款"}
                  </button>
                )}
                {cancellable && (
                  <button
                    type="button"
                    className="pill outline"
                    disabled={cancel.isPending || pay.isPending}
                    onClick={() => {
                      if (window.confirm(`要取消「${booking.service_name}」${day} ${time} 嗎？`))
                        cancel.mutate(booking);
                    }}
                  >
                    取消預約
                  </button>
                )}
                {booking.status === "cancelled" && booking.stylist_id && (
                  <Link to={`/barbers?barber=${booking.stylist_id}`} className="text-link">
                    回到理髮師頁面
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
