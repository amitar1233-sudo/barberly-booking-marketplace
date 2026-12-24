import type { Session } from "@supabase/supabase-js";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import App from "@/App";

type Listener = (event: string, session: Session | null) => void;

const auth = vi.hoisted(() => ({
  session: null as unknown,
  listeners: new Set<(event: string, session: never) => void>(),
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      signUp: auth.signUp,
      signInWithPassword: auth.signInWithPassword,
      signOut: auth.signOut,
      onAuthStateChange: (listener: Listener) => {
        auth.listeners.add(listener);
        queueMicrotask(() => listener("INITIAL_SESSION", auth.session as Session | null));
        return { data: { subscription: { unsubscribe: () => auth.listeners.delete(listener) } } };
      },
    },
  },
}));

vi.mock("@/lib/shop", async (original) => ({
  ...(await original<typeof import("@/lib/shop")>()),
  fetchShop: async () => null,
}));

const isAdmin = vi.hoisted(() => ({ value: false }));
vi.mock("@/lib/payout", async (original) => ({
  ...(await original<typeof import("@/lib/payout")>()),
  fetchIsAdmin: async () => isAdmin.value,
  fetchOwedPayments: async () => [],
  fetchPayouts: async () => [],
}));

vi.mock("@/lib/booking", async (original) => ({
  ...(await original<typeof import("@/lib/booking")>()),
  fetchBarbers: async () => [],
}));

function sessionFor(role: string) {
  return { user: { id: "owner-1", email: "ana@barberly.test", user_metadata: { role } } } as unknown as Session;
}

function setSession(session: Session | null) {
  auth.session = session;
  auth.listeners.forEach((listener) => (listener as Listener)("CHANGED", session));
}

async function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
  await act(async () => {});
}

async function submitForm() {
  fireEvent.change(screen.getByLabelText("Email address"), {
    target: { value: "ana@barberly.test" },
  });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "correct-horse" } });
  await act(async () => {
    fireEvent.submit(screen.getByLabelText("Password").closest("form")!);
  });
}

beforeEach(() => {
  auth.session = null;
  auth.listeners.clear();
  vi.resetAllMocks();
});

describe("Auth", () => {
  it("signs up with the Barber role and lands on /barbers with the barber tag", async () => {
    auth.signUp.mockImplementation(async ({ options }) => {
      const session = sessionFor(options.data.role);
      setSession(session);
      return { data: { session }, error: null };
    });
    await renderAt("/login");
    fireEvent.click(screen.getByRole("button", { name: "Sign Up" }));
    fireEvent.click(screen.getByRole("button", { name: "Barber" }));
    await submitForm();

    expect(auth.signUp.mock.calls[0]![0].options.data).toEqual({ role: "shop" });
    expect(await screen.findByText("Hi ana@barberly.test")).toBeInTheDocument();
    expect(screen.getByText("barber")).toBeInTheDocument();
  });

  it("asks the user to confirm their email when sign-up returns no session", async () => {
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
    await renderAt("/login");
    fireEvent.click(screen.getByRole("button", { name: "Sign Up" }));
    await submitForm();

    expect(auth.signUp.mock.calls[0]![0].options.data).toEqual({ role: "customer" });
    expect(screen.getByRole("status")).toHaveTextContent("Check your email");
  });

  it("signs in to /barbers without a tag for customers, then signs out to /login", async () => {
    auth.signInWithPassword.mockImplementation(async () => {
      const session = sessionFor("customer");
      setSession(session);
      return { data: { session }, error: null };
    });
    auth.signOut.mockImplementation(async () => {
      setSession(null);
      return { error: null };
    });
    await renderAt("/login");
    await submitForm();
    expect(await screen.findByText("Hi ana@barberly.test")).toBeInTheDocument();
    expect(screen.queryByText("barber")).not.toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Sign Out" }));
    });
    expect(screen.getByRole("heading", { name: "Welcome back." })).toBeInTheDocument();
  });

  it("shows the reason when sign-in fails", async () => {
    auth.signInWithPassword.mockResolvedValue({
      data: { session: null },
      error: { message: "Invalid login credentials" },
    });
    await renderAt("/login");
    await submitForm();
    expect(screen.getByRole("status")).toHaveTextContent("Invalid login credentials");
  });

  it("shows Payouts only to accounts the database calls admins, whatever their role says", async () => {
    auth.session = sessionFor("admin");
    await renderAt("/barbers");
    expect(screen.queryByRole("heading", { name: "Payouts" })).not.toBeInTheDocument();
    cleanup();

    isAdmin.value = true;
    auth.session = { user: { ...sessionFor("customer").user, id: "admin-1" } } as Session;
    await renderAt("/barbers");
    expect(await screen.findByRole("heading", { name: "Payouts" })).toBeInTheDocument();
    isAdmin.value = false;
  });
});
