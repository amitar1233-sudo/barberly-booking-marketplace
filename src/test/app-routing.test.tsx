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
    ["/barbers", "Welcome back."], // signed out, so it redirects to /login
    ["/dashboard", "Page not found"],
  ])("renders %s", async (path, heading) => {
    renderAt(path);
    expect(await screen.findByRole("heading", { name: heading })).toBeInTheDocument();
  });

  it("applies the service filter from the URL and clears it from a chip", () => {
    renderAt("/?service=Perm");
    expect(screen.getAllByRole("button", { name: /^View / })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "All" }));
    expect(screen.getAllByRole("button", { name: /^View / })).toHaveLength(4);
  });
});
