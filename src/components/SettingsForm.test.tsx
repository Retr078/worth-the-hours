import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { browserTimeZone } from "@/lib/calendar";
import { fail, ok } from "@/lib/result";
import type { Settings } from "@/lib/types";
import { SettingsForm } from "./SettingsForm";

const saved: Settings = {
  activeCurrency: "USD",
  rates: {
    USD: { hourlyRateMinor: 2000, source: { mode: "hourly" } },
    EUR: { hourlyRateMinor: 1500, source: { mode: "hourly" } },
  },
};

describe("SettingsForm", () => {
  it("saves an hourly rate for the chosen currency", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn((s: Settings) => ok(s));
    render(<SettingsForm settings={null} onSave={onSave} />);
    await user.type(screen.getByLabelText(/your name/i), "Sam");

    await user.type(screen.getByLabelText(/hourly rate/i), "25.50");
    await user.click(screen.getByRole("button", { name: /save/i }));

    expect(onSave).toHaveBeenCalledWith({
      activeCurrency: "USD",
      rates: { USD: { hourlyRateMinor: 2550, source: { mode: "hourly" } } },
      profile: { name: "Sam", timeZone: browserTimeZone(), workType: "full" },
    });
    expect(await screen.findByRole("status")).toHaveTextContent(/saved/i);
  });

  it("prefills the saved rate for the active currency", () => {
    render(<SettingsForm settings={saved} onSave={() => ok(saved)} />);
    expect(screen.getByLabelText(/hourly rate/i)).toHaveValue("20.00");
  });

  it("clears the amount when switching between per hour and per month", async () => {
    const user = userEvent.setup();
    render(<SettingsForm settings={null} onSave={() => ok(saved)} />);
    await user.type(screen.getByLabelText(/your name/i), "Sam");

    await user.type(screen.getByLabelText(/hourly rate/i), "25");
    await user.click(screen.getByRole("radio", { name: /per month/i }));

    expect(screen.getByLabelText(/monthly income/i)).toHaveValue("");
  });

  it("loads the saved rate for another currency when the currency changes", async () => {
    const user = userEvent.setup();
    render(<SettingsForm settings={saved} onSave={() => ok(saved)} />);

    await user.selectOptions(screen.getByLabelText(/currency/i), "EUR");

    expect(screen.getByLabelText(/hourly rate/i)).toHaveValue("15.00");
  });

  it("derives and previews the hourly rate from monthly income", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn((s: Settings) => ok(s));
    render(<SettingsForm settings={null} onSave={onSave} />);
    await user.type(screen.getByLabelText(/your name/i), "Sam");

    await user.click(screen.getByRole("radio", { name: /per month/i }));
    await user.type(screen.getByLabelText(/monthly income/i), "3500");
    const days = screen.getByLabelText(/working days per month/i);
    await user.clear(days);
    await user.type(days, "21");

    expect(screen.getByText(/\$20\.83 per hour/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /save/i }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        rates: {
          USD: {
            hourlyRateMinor: 2083,
            source: {
              mode: "monthly",
              monthlyIncomeMinor: 350000,
              hoursPerDay: 8,
              weekdaysPerMonth: 21,
            },
          },
        },
      }),
    );
  });

  it("shows an error and does not save when the amount is invalid", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn((s: Settings) => ok(s));
    render(<SettingsForm settings={null} onSave={onSave} />);
    await user.type(screen.getByLabelText(/your name/i), "Sam");

    await user.type(screen.getByLabelText(/hourly rate/i), "abc");
    await user.click(screen.getByRole("button", { name: /save/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/valid amount/i);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("shows the error returned by onSave", async () => {
    const user = userEvent.setup();
    render(
      <SettingsForm settings={null} onSave={() => fail("Browser storage is full.")} />,
    );
    await user.type(screen.getByLabelText(/your name/i), "Sam");

    await user.type(screen.getByLabelText(/hourly rate/i), "20");
    await user.click(screen.getByRole("button", { name: /save/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Browser storage is full.");
  });

  it("marks the amount invalid and links it to the validation error", async () => {
    const user = userEvent.setup();
    render(<SettingsForm settings={null} onSave={(s) => ok(s)} />);
    await user.type(screen.getByLabelText(/your name/i), "Sam");

    await user.type(screen.getByLabelText(/hourly rate/i), "abc");
    await user.click(screen.getByRole("button", { name: /save/i }));

    const amount = screen.getByLabelText(/hourly rate/i);
    expect(amount).toHaveAttribute("aria-invalid", "true");
    expect(amount).toHaveAccessibleDescription(/valid amount/i);
  });

  it("does not blame the inputs when saving to storage fails", async () => {
    const user = userEvent.setup();
    render(<SettingsForm settings={null} onSave={() => fail("Browser storage is full.")} />);
    await user.type(screen.getByLabelText(/your name/i), "Sam");

    await user.type(screen.getByLabelText(/hourly rate/i), "20");
    await user.click(screen.getByRole("button", { name: /save/i }));

    expect(screen.getByLabelText(/hourly rate/i)).not.toHaveAttribute("aria-invalid");
  });

  it("clears the invalid state when the user edits again", async () => {
    const user = userEvent.setup();
    render(<SettingsForm settings={null} onSave={(s) => ok(s)} />);
    await user.type(screen.getByLabelText(/your name/i), "Sam");
    await user.type(screen.getByLabelText(/hourly rate/i), "abc");
    await user.click(screen.getByRole("button", { name: /save/i }));

    await user.type(screen.getByLabelText(/hourly rate/i), "1");

    expect(screen.getByLabelText(/hourly rate/i)).not.toHaveAttribute("aria-invalid");
  });

  it("keeps its alert and status regions mounted before any message", () => {
    render(<SettingsForm settings={null} onSave={(s) => ok(s)} />);
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  describe("profile", () => {
    it("asks for a name and a time zone, defaulting to this browser's zone", () => {
      render(<SettingsForm settings={null} onSave={(s) => ok(s)} />);
      expect(screen.getByLabelText(/your name/i)).toHaveValue("");
      expect(screen.getByLabelText(/time zone/i)).toHaveValue(browserTimeZone());
    });

    it("refuses to save without a name and marks the name field", async () => {
      const user = userEvent.setup();
      const onSave = vi.fn((s: Settings) => ok(s));
      render(<SettingsForm settings={null} onSave={onSave} />);
      await user.type(screen.getByLabelText(/hourly rate/i), "20");

      await user.click(screen.getByRole("button", { name: /save/i }));

      expect(onSave).not.toHaveBeenCalled();
      expect(screen.getByLabelText(/your name/i)).toHaveAttribute("aria-invalid", "true");
      expect(screen.getByLabelText(/your name/i)).toHaveAccessibleDescription(/enter your name/i);
      expect(screen.getByLabelText(/hourly rate/i)).not.toHaveAttribute("aria-invalid");
    });

    it("saves the chosen time zone with the rate", async () => {
      const user = userEvent.setup();
      const onSave = vi.fn((s: Settings) => ok(s));
      render(<SettingsForm settings={null} onSave={onSave} />);

      await user.type(screen.getByLabelText(/your name/i), "Sam");
      await user.selectOptions(screen.getByLabelText(/time zone/i), "Asia/Tokyo");
      await user.type(screen.getByLabelText(/hourly rate/i), "20");
      await user.click(screen.getByRole("button", { name: /save/i }));

      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ profile: { name: "Sam", timeZone: "Asia/Tokyo", workType: "full" } }),
      );
    });

    it("prefills the saved profile", () => {
      const withProfile: Settings = { ...saved, profile: { name: "Ana", timeZone: "Europe/Lisbon" } };
      render(<SettingsForm settings={withProfile} onSave={(s) => ok(s)} />);
      expect(screen.getByLabelText(/your name/i)).toHaveValue("Ana");
      expect(screen.getByLabelText(/time zone/i)).toHaveValue("Europe/Lisbon");
    });

    it("keeps the profile when only the rate is edited", async () => {
      const user = userEvent.setup();
      const onSave = vi.fn((s: Settings) => ok(s));
      const withProfile: Settings = { ...saved, profile: { name: "Ana", timeZone: "Europe/Lisbon" } };
      render(<SettingsForm settings={withProfile} onSave={onSave} />);

      await user.clear(screen.getByLabelText(/hourly rate/i));
      await user.type(screen.getByLabelText(/hourly rate/i), "30");
      await user.click(screen.getByRole("button", { name: /save/i }));

      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ profile: { name: "Ana", timeZone: "Europe/Lisbon", workType: "full" } }),
      );
    });

    it("labels the button for first-use setup", () => {
      render(<SettingsForm settings={null} onSave={(s) => ok(s)} variant="onboarding" />);
      expect(screen.getByRole("button", { name: "Get started" })).toBeInTheDocument();
    });
  });

  describe("marking only the field at fault", () => {
    const fillAndSave = async (user: ReturnType<typeof userEvent.setup>) => {
      await user.type(screen.getByLabelText(/your name/i), "Sam");
      await user.click(screen.getByRole("radio", { name: /per month/i }));
      await user.type(screen.getByLabelText(/monthly income/i), "4000");
    };

    it("marks hours per day when it is out of range", async () => {
      const user = userEvent.setup();
      render(<SettingsForm settings={null} onSave={(s) => ok(s)} />);
      await fillAndSave(user);
      await user.clear(screen.getByLabelText(/hours per day/i));
      await user.type(screen.getByLabelText(/hours per day/i), "30");

      await user.click(screen.getByRole("button", { name: /save/i }));

      expect(screen.getByLabelText(/hours per day/i)).toHaveAttribute("aria-invalid", "true");
      expect(screen.getByLabelText(/monthly income/i)).not.toHaveAttribute("aria-invalid");
      expect(screen.getByLabelText(/working days per month/i)).not.toHaveAttribute("aria-invalid");
    });

    it("marks working days when that is what is wrong", async () => {
      const user = userEvent.setup();
      render(<SettingsForm settings={null} onSave={(s) => ok(s)} />);
      await fillAndSave(user);
      await user.clear(screen.getByLabelText(/working days per month/i));
      await user.type(screen.getByLabelText(/working days per month/i), "40");

      await user.click(screen.getByRole("button", { name: /save/i }));

      expect(screen.getByLabelText(/working days per month/i)).toHaveAttribute("aria-invalid", "true");
      expect(screen.getByLabelText(/hours per day/i)).not.toHaveAttribute("aria-invalid");
    });
  });

  it("announces a repeated save again", async () => {
    const user = userEvent.setup();
    render(<SettingsForm settings={null} onSave={(s) => ok(s)} />);
    await user.type(screen.getByLabelText(/your name/i), "Sam");
    await user.type(screen.getByLabelText(/hourly rate/i), "20");

    await user.click(screen.getByRole("button", { name: /save/i }));
    const first = screen.getByText("Settings saved.");
    await user.click(screen.getByRole("button", { name: /save/i }));

    expect(screen.getByText("Settings saved.")).not.toBe(first);
  });
});

describe("part-time hours across currencies", () => {
  it("does not fill full-time hours into a rate saved without a schedule", async () => {
    const user = userEvent.setup();
    const rate = { hourlyRateMinor: 2000, source: { mode: "hourly" as const } };
    render(
      <SettingsForm
        settings={{
          activeCurrency: "USD",
          rates: { USD: rate, EUR: rate },
          profile: { name: "Sam", timeZone: "UTC", workType: "part" },
        }}
        onSave={vi.fn()}
      />,
    );
    await user.selectOptions(screen.getByLabelText("Currency"), "EUR");
    expect(screen.getByLabelText("Hours per day")).toHaveValue("");
  });
});
