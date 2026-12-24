import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ShopDashboard } from "@/components/ShopDashboard";
import {
  addSlot,
  describeError,
  fetchShop,
  fetchShopBookings,
  saveShop,
  type Shop,
} from "@/lib/shop";

vi.mock("@/lib/shop", async (original) => ({
  ...(await original<typeof import("@/lib/shop")>()),
  fetchShop: vi.fn(),
  fetchShopBookings: vi.fn(),
  saveShop: vi.fn(async () => {}),
  addSlot: vi.fn(async () => {}),
  styleImageUrl: (path: string) => `/${path}`,
}));

const shop: Shop = {
  id: "shop-1",
  name: "Haru Kids",
  description: "",
  min_age: 6,
  max_age: 12,
  shop_payment_details: null,
  stylists: [
    {
      id: "stylist-1",
      name: "Haruto",
      specialty: "Kids",
      bio: "",
      style_name: "Mash",
      style_image_path: "mash.png",
      services: [{ id: "s1", name: "Cut", description: "", price_twd: 1200, duration_minutes: 45 }],
      stylist_slots: [],
    },
  ],
};

async function renderTab(tab: string, data: Shop | null) {
  vi.mocked(fetchShop).mockResolvedValue(data);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[`/barbers?tab=${tab}`]}>
        <ShopDashboard ownerId="owner-1" />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { level: 1, name: data?.name ?? "建立您的店鋪" });
  await act(async () => {});
}

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const submit = (button: string) =>
  act(async () => {
    fireEvent.submit(screen.getByRole("button", { name: button }).closest("form")!);
  });

beforeEach(() => vi.clearAllMocks());

describe("ShopDashboard", () => {
  it("saves the shop and its payout details", async () => {
    await renderTab("shop", null);
    fill("店鋪名稱", " Haru Kids ");
    fill("服務年齡（從）", "6");
    fill("服務年齡（到）", "12");
    fill("銀行名稱", "Sample Bank");
    fill("銀行代碼", "000");
    fill("戶名", "Haru");
    fill("帳號", "000-000-000000");
    await submit("儲存店鋪資料");
    expect(saveShop).toHaveBeenCalledWith(
      "owner-1",
      { name: "Haru Kids", description: "", min_age: 6, max_age: 12 },
      {
        bank_name: "Sample Bank",
        bank_code: "000",
        branch_name: "",
        account_name: "Haru",
        account_number: "000-000-000000",
      },
    );
  });

  it("rejects an age range that runs backwards", async () => {
    await renderTab("shop", shop);
    fill("服務年齡（從）", "13");
    await submit("儲存店鋪資料");
    expect(screen.getByRole("alert")).toHaveTextContent("起始年齡");
    expect(saveShop).not.toHaveBeenCalled();
  });

  it("asks for the shop before stylists can be added", async () => {
    await renderTab("stylists", null);
    expect(screen.getByText(/請先在「店鋪與收款」/)).toBeInTheDocument();
  });

  it("lists services and only accepts slots that end after they start", async () => {
    await renderTab("services", shop);
    expect(screen.getByText("NT$1,200")).toBeInTheDocument();
    fill("日期", "2027-01-09");
    fill("開始時間", "11:00");
    fill("結束時間", "10:00");
    await submit("新增時段");
    expect(addSlot).not.toHaveBeenCalled();
    fill("結束時間", "12:00");
    await submit("新增時段");
    expect(addSlot).toHaveBeenCalledWith(
      "stylist-1",
      new Date("2027-01-09T11:00"),
      new Date("2027-01-09T12:00"),
    );
  });

  it("lists the shop's bookings, with cancelled ones apart from what is coming up", async () => {
    const booking = {
      id: "b1",
      status: "reserved" as const,
      customer: "ann***@example.com",
      stylist_name: "Haruto",
      service_name: "Cut",
      price_twd: 1200,
      starts_at: "2099-01-09T02:00:00Z",
      ends_at: "2099-01-09T03:00:00Z",
      paid_at: "2098-12-01T00:00:00Z",
    };
    vi.mocked(fetchShopBookings).mockResolvedValue([
      booking,
      { ...booking, id: "b2", status: "cancelled", customer: "bob***@example.com", paid_at: null },
    ]);
    await renderTab("bookings", shop);
    const [upcoming, rest] = await screen.findAllByRole("table");
    expect(upcoming).toHaveTextContent(/ann\*\*\*@example\.com.*已付款/);
    expect(rest).toHaveTextContent(/bob\*\*\*@example\.com.*已取消/);
  });

  it("explains an overlapping slot", () => {
    expect(describeError({ code: "23P01", message: "raw" })).toContain("重疊");
  });
});
