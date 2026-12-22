import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Currency } from "@/lib/currency";
import type { DecisionInput } from "@/lib/decision";
import { fail, ok } from "@/lib/result";
import type { Decision, Settings, Tag } from "@/lib/types";
import { DecisionForm } from "./DecisionForm";

const settings: Settings = {
  activeCurrency: "USD",
  rates: { USD: { hourlyRateMinor: 2000, source: { mode: "hourly" } } },
};

const tags: Tag[] = [
  { id: "t-food", name: "Food" },
  { id: "t-fun", name: "Entertainment" },
];

const toDecision = (input: DecisionInput): Decision => ({
  ...input,
  title: input.title.trim(),
  id: "d1",
  hourlyRateAtDecisionMinor: 2000,
  hoursCost: input.priceMinor / 2000,
  createdAt: "2026-06-15T12:00:00.000Z",
});

function setup(overrides: Partial<React.ComponentProps<typeof DecisionForm>> = {}) {
  const onRecord = vi.fn((input: DecisionInput) => ok(toDecision(input)));
  const onAddTag = vi.fn((name: string) => ok({ id: "t-new", name }));
  const onChangeCurrency = vi.fn((currency: Currency) =>
    ok<Settings>({ activeCurrency: currency, rates: settings.rates }),
  );
  const utils = render(
    <DecisionForm
      settings={settings}
      tags={tags}
      onRecord={onRecord}
      onWait={vi.fn()}
      onAddTag={onAddTag}
      onChangeCurrency={onChangeCurrency}
      {...overrides}
    />,
  );
  return { onRecord, onAddTag, onChangeCurrency, user: userEvent.setup(), ...utils };
}

describe("DecisionForm", () => {
  it("asks the user to set a rate when none exists for the active currency", () => {
    setup({ settings: null });
    expect(screen.getByRole("link", { name: /settings/i })).toHaveAttribute(
      "href",
      "/settings",
    );
    expect(screen.queryByRole("button", { name: /buy/i })).not.toBeInTheDocument();
  });

  it("previews the hours of work while the price is typed", async () => {
    const { user } = setup();
    await user.type(screen.getByLabelText(/price/i), "100");
    expect(screen.getByText(/5h of work/)).toBeInTheDocument();
  });

  it("shows disposable hours with the usual hours beside them", async () => {
    const { user } = setup({
      settings: {
        ...settings,
        bills: [{ id: "b1", name: "Rent", amountMinor: 173333, currency: "USD" }],
      },
    });
    await user.type(screen.getByLabelText(/price/i), "100");
    expect(screen.getByLabelText(/price/i)).toHaveAccessibleDescription(
      /10h of disposable income.*\$10\.00\/hour after bills.*5h of work/,
    );
  });

  it("calls the hours disposable income in the confirmation too", async () => {
    const { user } = setup({
      settings: {
        ...settings,
        bills: [{ id: "b1", name: "Rent", amountMinor: 173333, currency: "USD" }],
      },
    });
    await user.type(screen.getByLabelText(/what is it/i), "Lamp");
    await user.type(screen.getByLabelText(/price/i), "100");
    await user.selectOptions(screen.getByLabelText(/^tag$/i), "t-fun");
    await user.click(screen.getByRole("button", { name: "Skip" }));
    expect(screen.getByRole("status")).toHaveTextContent("of disposable income)");
  });

  it("records a skip with the right input and confirms what was saved", async () => {
    const { user, onRecord } = setup();

    await user.type(screen.getByLabelText(/what is it/i), "Headphones");
    await user.type(screen.getByLabelText(/price/i), "100");
    await user.selectOptions(screen.getByLabelText(/^tag$/i), "t-fun");
    await user.click(screen.getByRole("button", { name: /skip/i }));

    expect(onRecord).toHaveBeenCalledWith({
      title: "Headphones",
      priceMinor: 10000,
      currency: "USD",
      tagId: "t-fun",
      outcome: "skip",
    });
    expect(await screen.findByRole("status")).toHaveTextContent(/saved/i);
    expect(screen.getByLabelText(/what is it/i)).toHaveValue("");
    expect(screen.getByLabelText(/price/i)).toHaveValue("");
  });

  it("records a buy", async () => {
    const { user, onRecord } = setup();

    await user.type(screen.getByLabelText(/what is it/i), "Lunch");
    await user.type(screen.getByLabelText(/price/i), "12.50");
    await user.selectOptions(screen.getByLabelText(/^tag$/i), "t-food");
    await user.click(screen.getByRole("button", { name: /buy/i }));

    expect(onRecord).toHaveBeenCalledWith(
      expect.objectContaining({ priceMinor: 1250, outcome: "buy" }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(/spent/i);
  });

  it("shows an error and does not record when the price is invalid", async () => {
    const { user, onRecord } = setup();

    await user.type(screen.getByLabelText(/what is it/i), "Lunch");
    await user.type(screen.getByLabelText(/price/i), "abc");
    await user.click(screen.getByRole("button", { name: /buy/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/valid amount/i);
    expect(onRecord).not.toHaveBeenCalled();
  });

  it("keeps the form filled and shows the error when recording fails", async () => {
    const { user } = setup({ onRecord: () => fail("Choose a tag") });

    await user.type(screen.getByLabelText(/what is it/i), "Lunch");
    await user.type(screen.getByLabelText(/price/i), "12");
    await user.click(screen.getByRole("button", { name: /buy/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Choose a tag");
    expect(screen.getByLabelText(/what is it/i)).toHaveValue("Lunch");
  });

  it("adds a new tag and selects it", async () => {
    const { user, onAddTag, rerender, onRecord } = setup();
    // The parent owns tags; simulate it re-rendering with the new tag included.
    onAddTag.mockImplementation((name: string) => {
      const tag = { id: "t-new", name };
      rerender(
        <DecisionForm
          settings={settings}
          tags={[...tags, tag]}
          onRecord={onRecord}
          onWait={vi.fn()}
          onAddTag={onAddTag}
          onChangeCurrency={() => ok(settings)}
        />,
      );
      return ok(tag);
    });

    await user.type(screen.getByLabelText(/new tag/i), "Travel");
    await user.click(screen.getByRole("button", { name: /add tag/i }));

    expect(onAddTag).toHaveBeenCalledWith("Travel");
    expect(screen.getByLabelText(/^tag$/i)).toHaveValue("t-new");
  });

  it("shows a currency picker set to the remembered currency", () => {
    setup({
      settings: { ...settings, activeCurrency: "USD" },
    });
    expect(screen.getByLabelText(/^currency$/i)).toHaveValue("USD");
    expect(screen.getByLabelText(/price \(usd\)/i)).toBeInTheDocument();
  });

  it("asks the parent to remember a newly chosen currency", async () => {
    const { user, onChangeCurrency } = setup();
    await user.selectOptions(screen.getByLabelText(/^currency$/i), "EUR");
    expect(onChangeCurrency).toHaveBeenCalledWith("EUR");
  });

  it("keeps the currency picker visible when the chosen currency has no rate yet", () => {
    setup({ settings: { activeCurrency: "EUR", rates: settings.rates } });
    expect(screen.getByLabelText(/^currency$/i)).toHaveValue("EUR");
    expect(screen.getByText(/hourly rate for EUR/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /buy/i })).not.toBeInTheDocument();
  });

  it("shows the error when the currency cannot be saved", async () => {
    const { user } = setup({ onChangeCurrency: () => fail("Browser storage is full.") });
    await user.selectOptions(screen.getByLabelText(/^currency$/i), "EUR");
    expect(await screen.findByRole("alert")).toHaveTextContent("Browser storage is full.");
  });

  it("records decisions in the chosen currency", async () => {
    const eurSettings: Settings = {
      activeCurrency: "EUR",
      rates: { EUR: { hourlyRateMinor: 1500, source: { mode: "hourly" } } },
    };
    const { user, onRecord } = setup({ settings: eurSettings });

    await user.type(screen.getByLabelText(/what is it/i), "Book");
    await user.type(screen.getByLabelText(/price/i), "15");
    await user.selectOptions(screen.getByLabelText(/^tag$/i), "t-food");
    await user.click(screen.getByRole("button", { name: /skip/i }));

    expect(onRecord).toHaveBeenCalledWith(
      expect.objectContaining({ currency: "EUR", priceMinor: 1500 }),
    );
  });

  it("adds the tag when Enter is pressed in the new tag field", async () => {
    const { user, onAddTag, onRecord } = setup();

    await user.type(screen.getByLabelText(/new tag/i), "Travel{Enter}");

    expect(onAddTag).toHaveBeenCalledWith("Travel");
    expect(onRecord).not.toHaveBeenCalled();
  });

  it("shows the error when adding a tag fails", async () => {
    const { user } = setup({ onAddTag: () => fail("A tag named \"Food\" already exists.") });

    await user.type(screen.getByLabelText(/new tag/i), "Food");
    await user.click(screen.getByRole("button", { name: /add tag/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/already exists/i);
  });

  describe("error messages and fields", () => {
    it("marks the price invalid and links it to the error", async () => {
      const { user } = setup();
      await user.type(screen.getByLabelText(/what is it/i), "Lunch");
      await user.type(screen.getByLabelText(/price/i), "abc");
      await user.click(screen.getByRole("button", { name: /buy/i }));

      const price = screen.getByLabelText(/price/i);
      expect(price).toHaveAttribute("aria-invalid", "true");
      expect(price).toHaveAccessibleDescription(/valid amount/i);
      expect(screen.getByLabelText(/what is it/i)).not.toHaveAttribute("aria-invalid");
    });

    it("marks the tag invalid when no tag was chosen", async () => {
      const { user } = setup({ onRecord: () => fail("Choose a tag") });
      await user.type(screen.getByLabelText(/what is it/i), "Lunch");
      await user.type(screen.getByLabelText(/price/i), "12");
      await user.click(screen.getByRole("button", { name: /buy/i }));

      expect(screen.getByLabelText(/^tag$/i)).toHaveAttribute("aria-invalid", "true");
      expect(screen.getByLabelText(/^tag$/i)).toHaveAccessibleDescription("Choose a tag");
    });

    it("marks the title invalid when it is blank", async () => {
      const { user } = setup({ onRecord: () => fail("Enter a title.") });
      await user.type(screen.getByLabelText(/price/i), "12");
      await user.click(screen.getByRole("button", { name: /buy/i }));

      expect(screen.getByLabelText(/what is it/i)).toHaveAttribute("aria-invalid", "true");
    });

    it("marks the new tag field invalid when adding a tag fails", async () => {
      const { user } = setup({ onAddTag: () => fail("That tag already exists.") });
      await user.type(screen.getByLabelText(/new tag/i), "Food");
      await user.click(screen.getByRole("button", { name: /add tag/i }));

      expect(screen.getByLabelText(/new tag/i)).toHaveAttribute("aria-invalid", "true");
    });

    it("clears the invalid state once the user edits", async () => {
      const { user } = setup();
      await user.type(screen.getByLabelText(/price/i), "abc");
      await user.click(screen.getByRole("button", { name: /buy/i }));
      expect(screen.getByLabelText(/price/i)).toHaveAttribute("aria-invalid", "true");

      await user.type(screen.getByLabelText(/price/i), "1");

      expect(screen.getByLabelText(/price/i)).not.toHaveAttribute("aria-invalid");
      expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    });

    it("keeps one alert region and one status region mounted from the start", () => {
      setup();
      expect(screen.getByRole("alert")).toBeEmptyDOMElement();
      expect(screen.getByRole("status")).toBeEmptyDOMElement();
    });
  });

  describe("small usability details", () => {
    it("clears the typed price when the currency changes", async () => {
      const eurSettings: Settings = {
        activeCurrency: "EUR",
        rates: { EUR: { hourlyRateMinor: 1500, source: { mode: "hourly" } } },
      };
      const { user } = setup({ settings: eurSettings });
      await user.type(screen.getByLabelText(/price/i), "1500");

      await user.selectOptions(screen.getByLabelText("Currency", { exact: true }), "USD");

      expect(screen.getByLabelText(/price/i)).toHaveValue("");
    });

    it("links the hours preview to the price field instead of announcing every keystroke", async () => {
      const { user } = setup();
      await user.type(screen.getByLabelText(/price/i), "100");

      expect(screen.getByLabelText(/price/i)).toHaveAccessibleDescription(/5h of work/);
      expect(document.querySelector("[aria-live]")).toBeNull();
    });

    it("says what the Buy and Skip buttons record", () => {
      setup();
      expect(screen.getByText(/buy records what you spend/i)).toBeInTheDocument();
    });

    it("announces the same error again when it repeats", async () => {
      const { user } = setup({ onRecord: () => fail("Choose a tag") });
      await user.type(screen.getByLabelText(/what is it/i), "Lunch");
      await user.type(screen.getByLabelText(/price/i), "12");

      await user.click(screen.getByRole("button", { name: /buy/i }));
      const message = () => within(screen.getByRole("alert")).getByText("Choose a tag");
      const first = message();
      await user.click(screen.getByRole("button", { name: /buy/i }));

      expect(message()).not.toBe(first);
    });
  });
});

describe("a cleared date", () => {
  it("is an error rather than quietly meaning today", async () => {
    const user = userEvent.setup();
    const onRecord = vi.fn();
    render(
      <DecisionForm
        settings={{ activeCurrency: "USD", rates: { USD: { hourlyRateMinor: 2000, source: { mode: "hourly" } } } }}
        tags={[{ id: "t1", name: "Food" }]}
        onRecord={onRecord}
        onWait={vi.fn()}
        onAddTag={vi.fn()}
        onChangeCurrency={vi.fn()}
      />,
    );
    await user.type(screen.getByLabelText(/^price/i), "5");
    await user.clear(screen.getByLabelText("Date"));
    await user.click(screen.getByRole("button", { name: "Buy" }));
    expect(onRecord).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Date")).toHaveAttribute("aria-invalid", "true");
  });
});

describe("Wait", () => {
  const fill = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(screen.getByLabelText("What is it?"), "Lamp");
    await user.type(screen.getByLabelText(/^price/i), "30");
    await user.selectOptions(screen.getByLabelText("Tag"), "t-fun");
  };
  const parked = () =>
    vi.fn(() =>
      ok({
        id: "w1",
        title: "Lamp",
        priceMinor: 3000,
        currency: "USD" as const,
        tagId: "t-fun",
        createdAt: "2026-06-15T12:00:00.000Z",
        askAgainOn: "2026-06-18",
      }),
    );

  it("parks the item without recording a decision", async () => {
    const onWait = parked();
    const { user, onRecord } = setup({ onWait });
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Wait" }));

    expect(onWait).toHaveBeenCalledWith(
      { title: "Lamp", priceMinor: 3000, currency: "USD", tagId: "t-fun" },
      24,
    );
    expect(onRecord).not.toHaveBeenCalled();
    expect(screen.getByText(/ask again in 24 hours/i, { selector: "[role=status] *" })).toBeInTheDocument();
    expect(screen.getByLabelText("What is it?")).toHaveValue("");
  });

  it("waits for the chosen time", async () => {
    const onWait = parked();
    const { user } = setup({ onWait });
    await fill(user);
    expect(screen.getByLabelText("Wait for")).toHaveValue("24");
    await user.selectOptions(screen.getByLabelText("Wait for"), "72 hours");
    await user.click(screen.getByRole("button", { name: "Wait" }));
    expect(onWait).toHaveBeenCalledWith(expect.anything(), 72);
    expect(screen.getByText(/ask again in 72 hours/i, { selector: "[role=status] *" })).toBeInTheDocument();
  });

  it("offers 24 hours, 72 hours and 7 days", () => {
    setup();
    const options = within(screen.getByLabelText("Wait for")).getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(["24 hours", "72 hours", "7 days"]);
  });

  it("refuses an earlier date, since that purchase already happened", async () => {
    const onWait = parked();
    const { user } = setup({ onWait });
    await fill(user);
    await user.clear(screen.getByLabelText("Date"));
    await user.type(screen.getByLabelText("Date"), "2026-01-01");
    await user.click(screen.getByRole("button", { name: "Wait" }));

    expect(onWait).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Date")).toHaveAttribute("aria-invalid", "true");
  });

  it("marks the price when it cannot be read", async () => {
    const onWait = parked();
    const { user } = setup({ onWait });
    await user.click(screen.getByRole("button", { name: "Wait" }));
    expect(onWait).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/^price/i)).toHaveAttribute("aria-invalid", "true");
  });
});

describe("DecisionForm context chips", () => {
  const fill = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(screen.getByLabelText(/what is it/i), "Lamp");
    await user.type(screen.getByLabelText(/price/i), "30");
    await user.selectOptions(screen.getByLabelText(/^tag$/i), "t-fun");
  };
  const chip = (name: string) => screen.getByRole("button", { name });

  it("sends the picked chips, then clears them for the next item", async () => {
    const { user, onRecord } = setup();
    await fill(user);
    await user.click(screen.getByText("Add context (optional)"));
    await user.click(chip("Phone"));
    await user.click(chip("Bored"));
    expect(chip("Bored")).toHaveAttribute("aria-pressed", "true");
    // A mark as well as colour, which high-contrast modes override.
    expect(chip("Bored")).toHaveTextContent("✓");
    expect(chip("Happy")).not.toHaveTextContent("✓");
    await user.click(chip("Skip"));

    expect(onRecord).toHaveBeenCalledWith(
      expect.objectContaining({ context: { device: "phone", mood: "bored" } }),
    );
    expect(chip("Bored")).toHaveAttribute("aria-pressed", "false");
  });

  it("leaves context out when a chip is tapped off again", async () => {
    const { user, onRecord } = setup();
    await fill(user);
    await user.click(screen.getByText("Add context (optional)"));
    await user.click(chip("Home"));
    await user.click(chip("Home"));
    await user.click(chip("Buy"));

    expect(onRecord.mock.calls[0][0]).not.toHaveProperty("context");
  });

  it("sends the chips with Wait too", async () => {
    const onWait = vi.fn(() => fail<never>("nope"));
    const { user } = setup({ onWait });
    await fill(user);
    await user.click(screen.getByText("Add context (optional)"));
    await user.click(chip("Social media"));
    await user.click(chip("Wait"));

    expect(onWait).toHaveBeenCalledWith(
      expect.objectContaining({ context: { source: "social" } }),
      24,
    );
  });
});

describe("DecisionForm animations", () => {
  it.each([
    ["Skip", "skip"],
    ["Buy", "buy"],
    ["Wait", "wait"],
  ])("plays the %s animation after the choice is saved", async (button, kind) => {
    const { user, container } = setup({ onWait: vi.fn((input) => ok({ ...input, id: "w1", createdAt: "2026-06-15T12:00:00.000Z", askAgainOn: "2026-06-16" })) });
    await user.type(screen.getByLabelText("What is it?"), "Lamp");
    await user.type(screen.getByLabelText(/^price/i), "30");
    await user.selectOptions(screen.getByLabelText("Tag"), "Entertainment");
    expect(container.querySelector("[data-effect]")).toBeNull();
    await user.click(screen.getByRole("button", { name: button }));
    expect(container.querySelector("[data-effect]")).toHaveAttribute("data-effect", kind);
  });

  it("plays nothing when the entry is refused", async () => {
    const { user, container } = setup();
    await user.click(screen.getByRole("button", { name: "Skip" }));
    expect(container.querySelector("[data-effect]")).toBeNull();
  });
});
