import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import App from "@/App";

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe("App routing", () => {
  it.each([
    ["/", "Best booking experience"],
    ["/login", "Welcome back."],
    ["/barbers", "Your next great haircut starts here."],
    ["/barbers?role=shop", "A new chapter for your craft."],
    ["/dashboard", "Page not found"],
  ])("renders %s", (path, heading) => {
    renderAt(path);
    expect(screen.getByRole("heading", { name: heading })).toBeInTheDocument();
  });

  it("applies the service filter from the URL and clears it from a chip", () => {
    renderAt("/?service=Perm");
    expect(screen.getAllByRole("button", { name: /^View / })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(screen.getAllByRole("button", { name: /^View / })).toHaveLength(4);
  });

  it("carries the Barber role tab through to /barbers", () => {
    renderAt("/login");
    fireEvent.click(screen.getByRole("button", { name: "Sign Up" }));
    fireEvent.click(screen.getByRole("button", { name: "Barber" }));
    fireEvent.click(screen.getByRole("link", { name: /Explore barber preview/ }));
    expect(
      screen.getByRole("heading", { name: "A new chapter for your craft." }),
    ).toBeInTheDocument();
  });
});
