import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NavBar } from "./NavBar";

const pathname = vi.hoisted(() => ({ current: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.current }));

describe("NavBar", () => {
  it("renders a top navigation and a mobile tab bar with the same pages", () => {
    pathname.current = "/";
    render(<NavBar />);

    for (const label of ["Main", "Tab bar"]) {
      const nav = screen.getByRole("navigation", { name: label });
      expect(within(nav).getByRole("link", { name: /decide/i })).toHaveAttribute("href", "/");
      expect(within(nav).getByRole("link", { name: /history/i })).toHaveAttribute(
        "href",
        "/history",
      );
      expect(within(nav).getByRole("link", { name: /analytics/i })).toHaveAttribute(
        "href",
        "/analytics",
      );
      expect(within(nav).getByRole("link", { name: /settings/i })).toHaveAttribute(
        "href",
        "/settings",
      );
    }
  });

  it("marks the current page with aria-current in both navigations", () => {
    pathname.current = "/history";
    render(<NavBar />);

    const current = screen.getAllByRole("link", { current: "page" });
    expect(current).toHaveLength(2);
    for (const link of current) expect(link).toHaveAttribute("href", "/history");
  });

  it("only marks the home link current on the exact home path", () => {
    pathname.current = "/settings";
    render(<NavBar />);

    const home = screen.getAllByRole("link", { name: /decide/i });
    for (const link of home) expect(link).not.toHaveAttribute("aria-current");
  });

  it("keeps the mobile bar fixed to the bottom and the top nav hidden on small screens", () => {
    pathname.current = "/";
    render(<NavBar />);

    expect(screen.getByRole("navigation", { name: "Tab bar" })).toHaveClass(
      "fixed",
      "bottom-0",
      "md:hidden",
    );
    expect(screen.getByRole("navigation", { name: "Main" })).toHaveClass(
      "hidden",
      "md:flex",
    );
  });
});
