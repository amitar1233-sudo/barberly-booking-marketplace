import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AdminDashboard } from "@/components/AdminDashboard";
import { ShopEarnings } from "@/components/ShopEarnings";
import {
  buildPayout,
  fetchEarnings,
  fetchOwedPayments,
  fetchPayouts,
  markPayoutTransferred,
  type OwedPayment,
  type Payout,
} from "@/lib/payout";

vi.mock("@/lib/payout", async (original) => ({
  ...(await original<typeof import("@/lib/payout")>()),
  fetchOwedPayments: vi.fn(),
  fetchPayouts: vi.fn(),
  fetchEarnings: vi.fn(),
  buildPayout: vi.fn(),
  markPayoutTransferred: vi.fn(),
}));

const split = { gross_twd: 300, platform_fee_twd: 60, shop_cut_twd: 240 };
const owed: OwedPayment = {
  id: "p1",
  shop_id: "shop-1",
  shop_name: "Haru Kids",
  service_name: "Cut",
  customer_email: "ana@barberly.test",
  paid_at: "2026-12-24T04:00:00Z",
  ...split,
};
const pending: Payout = {
  id: "po1",
  shop_name: "Haru Kids",
  status: "pending",
  payment_count: 1,
  bank_name: "Bank",
  bank_code: "000",
  account_name: "Haru",
  account_number: "000-000000",
  note: "",
  created_at: "2026-12-24T04:00:00Z",
  transferred_at: null,
  ...split,
};
const transferred: Payout = {
  ...pending,
  status: "transferred",
  transferred_at: "2026-12-24T05:00:00Z",
};

async function show(ui: React.ReactElement) {
  render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);
  await act(async () => {});
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(fetchOwedPayments).mockResolvedValue([]);
  vi.mocked(fetchPayouts).mockResolvedValue([]);
});

describe("AdminDashboard", () => {
  it("builds a payout from one shop's payments", async () => {
    vi.mocked(fetchOwedPayments).mockResolvedValue([
      owed,
      { ...owed, id: "p2", shop_id: "shop-2", shop_name: "Tokyo Salon" },
    ]);
    await show(<AdminDashboard />);
    expect(await screen.findByRole("button", { name: "Build payout" })).toBeDisabled();
    fireEvent.click(await screen.findByRole("checkbox", { name: /Haru Kids/ }));
    expect(screen.getByRole("checkbox", { name: /Tokyo Salon/ })).toBeDisabled();
    await act(async () => {
      fireEvent.submit(screen.getByRole("button", { name: "Build payout" }).closest("form")!);
    });
    expect(vi.mocked(buildPayout).mock.calls[0]![0]).toEqual({ ids: ["p1"], note: "" });
  });

  it("marks a pending payout as transferred", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    vi.mocked(fetchPayouts).mockResolvedValue([pending]);
    await show(<AdminDashboard />);
    const mark = await screen.findByRole("button", { name: "Mark transferred" });
    vi.mocked(fetchPayouts).mockResolvedValue([transferred]);
    await act(async () => {
      fireEvent.click(mark);
    });
    expect(markPayoutTransferred).toHaveBeenCalledWith("po1");
    expect(await screen.findByText(/已轉帳 \/ Transferred/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark transferred" })).not.toBeInTheDocument();
  });
});

describe("ShopEarnings", () => {
  it("counts the shop's cut as owed, pending or transferred", async () => {
    vi.mocked(fetchEarnings).mockResolvedValue({
      owed: [{ ...owed, shop_cut_twd: 80 }],
      payouts: [
        { ...pending, id: "a", shop_cut_twd: 160 },
        { ...transferred, id: "b" },
      ],
    });
    await show(<ShopEarnings shopId="shop-1" />);
    const amounts = (await screen.findAllByRole("definition")).map((el) => el.textContent);
    expect(amounts).toEqual(["80 TWD", "160 TWD", "240 TWD"]);
  });
});
