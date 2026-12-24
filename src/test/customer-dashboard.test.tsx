import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CustomerDashboard } from "@/components/CustomerDashboard";
import {
  bookSlot,
  cancelBooking,
  confirmPayment,
  describeBookingError,
  fetchBarbers,
  fetchBookings,
  fetchOpenSlots,
  startCheckout,
  type Booking,
} from "@/lib/booking";

vi.mock("@/lib/booking", async (original) => ({
  ...(await original<typeof import("@/lib/booking")>()),
  fetchBarbers: vi.fn(),
  fetchOpenSlots: vi.fn(),
  fetchBookings: vi.fn(),
  bookSlot: vi.fn(),
  cancelBooking: vi.fn(),
  confirmPayment: vi.fn(),
  startCheckout: vi.fn(),
}));
vi.mock("@/lib/shop", async (original) => ({
  ...(await original<typeof import("@/lib/shop")>()),
  styleImageUrl: (path: string) => `/${path}`,
}));

const reserved: Booking = {
  id: "b1",
  stylist_id: "stylist-1",
  status: "reserved",
  shop_name: "Haru Kids",
  stylist_name: "Haruto",
  service_name: "Cut",
  price_twd: 800,
  starts_at: "2099-01-09T02:00:00Z",
  ends_at: "2099-01-09T03:00:00Z",
  paid_at: null,
};

async function renderAt(path: string) {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={[path]}>
        <CustomerDashboard customerId="customer-1" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await act(async () => {});
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchBarbers).mockResolvedValue([
    {
      id: "stylist-1",
      name: "Haruto",
      specialty: "Kids",
      bio: "",
      style_name: "Mash",
      style_image_path: "mash.png",
      shops: { name: "Haru Kids", description: "", min_age: 6, max_age: 12 },
      services: [
        { id: "cut", name: "Cut", description: "", price_twd: 800, duration_minutes: 45 },
        { id: "perm", name: "Perm", description: "", price_twd: 2000, duration_minutes: 90 },
      ],
    },
  ]);
  vi.mocked(fetchOpenSlots).mockResolvedValue([
    { id: "slot-1", starts_at: reserved.starts_at, ends_at: reserved.ends_at },
  ]);
  vi.mocked(fetchBookings).mockResolvedValue([reserved]);
});

describe("CustomerDashboard", () => {
  it("books a service and slot, then shows it as RESERVED", async () => {
    await renderAt("/barbers");
    fireEvent.click(await screen.findByRole("link", { name: "查看 Haruto" }));
    await screen.findByRole("radio", { name: /–/ });
    expect(screen.getByRole("button", { name: "確認預約" })).toBeDisabled();
    fireEvent.click(screen.getByRole("radio", { name: /Cut/ }));
    fireEvent.click(screen.getByRole("radio", { name: /–/ }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "確認預約" }));
    });
    expect(vi.mocked(bookSlot).mock.calls[0]![0]).toEqual({ slotId: "slot-1", serviceId: "cut" });
    expect(await screen.findByText("RESERVED")).toBeInTheDocument();
  });

  it("doesn't offer slots shorter than the service", async () => {
    await renderAt("/barbers?barber=stylist-1");
    await screen.findByRole("radio", { name: /–/ });
    fireEvent.click(screen.getByRole("radio", { name: /Perm/ }));
    expect(screen.getByRole("radio", { name: /時間不夠/ })).toBeDisabled();
  });

  it("cancels a booking and shows it as CANCELLED", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await renderAt("/barbers?tab=bookings");
    const cancel = await screen.findByRole("button", { name: "取消預約" });
    vi.mocked(fetchBookings).mockResolvedValue([{ ...reserved, status: "cancelled" }]);
    await act(async () => {
      fireEvent.click(cancel);
    });
    expect(cancelBooking).toHaveBeenCalledWith("b1");
    expect(await screen.findByText("CANCELLED")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "取消預約" })).not.toBeInTheDocument();
  });

  it("sends the customer to Stripe to pay", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    vi.mocked(startCheckout).mockRejectedValue({ code: "PAY_SETUP" });
    await renderAt("/barbers?tab=bookings");
    await act(async () => {
      fireEvent.click(await screen.findByRole("button", { name: "線上付款" }));
    });
    expect(startCheckout).toHaveBeenCalledWith("b1");
    expect(await screen.findByRole("alert")).toHaveTextContent("線上付款尚未設定完成");
    expect(screen.queryByText("PAID")).not.toBeInTheDocument();
  });

  it("shows a booking as paid once the server has confirmed it with Stripe", async () => {
    vi.mocked(confirmPayment).mockImplementation(async () => {
      vi.mocked(fetchBookings).mockResolvedValue([
        { ...reserved, paid_at: "2098-12-01T00:00:00Z" },
      ]);
      return "paid";
    });
    await renderAt("/barbers?tab=bookings&session_id=cs_test_1");
    expect(await screen.findByText(/付款完成/)).toBeInTheDocument();
    expect(confirmPayment).toHaveBeenCalledWith("cs_test_1");
    expect(await screen.findByText("PAID")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("doesn't call a booking paid when Stripe says it isn't", async () => {
    vi.mocked(confirmPayment).mockResolvedValue("unpaid");
    await renderAt("/barbers?tab=bookings&session_id=cs_test_1");
    expect(await screen.findByText(/還沒有完成/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "線上付款" })).toBeInTheDocument();
  });

  it("explains a slot that someone else just took", () => {
    expect(describeBookingError({ code: "23505", message: "raw" })).toContain("其他人");
  });
});
