import { fireEvent, render, screen, within } from "@testing-library/react";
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

type User = ReturnType<typeof userEvent.setup>;

const press = (user: User, name: string) => user.click(screen.getByRole("button", { name }));
const start = (user: User) => press(user, "Add a new purchase See what it costs in hours, then decide.");

/** Opens the pop-up and answers up to the price question. */
async function toPrice(user: User, title = "Lamp") {
  await start(user);
  await user.type(screen.getByLabelText("What is it?"), `${title}{Enter}`);
}

/** Answers everything up to the context question. */
async function toContext(user: User, { title = "Lamp", price = "30", tag = "Entertainment" } = {}) {
  await toPrice(user, title);
  await user.type(screen.getByLabelText(/^price/i), `${price}{Enter}`);
  await press(user, tag);
  await press(user, "Yes, today");
}

/** Answers everything up to Buy, Skip or Wait. */
async function toDecide(user: User, answers?: Parameters<typeof toContext>[1]) {
  await toContext(user, answers);
  await press(user, "Continue");
}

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

const withBills: Settings = {
  ...settings,
  bills: [{ id: "b1", name: "Rent", amountMinor: 173333, currency: "USD" }],
};
const inEuros: Settings = {
  activeCurrency: "EUR",
  rates: { EUR: { hourlyRateMinor: 1500, source: { mode: "hourly" } } },
};

describe("the purchase pop-up", () => {
  it("stays closed until the card is pressed, then asks one question", async () => {
    const { user } = setup();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await start(user);

    expect(screen.getByRole("dialog", { name: "Add a new purchase" })).toBeInTheDocument();
    expect(screen.getByLabelText("What is it?")).toHaveFocus();
    expect(screen.queryByLabelText(/^price/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Buy" })).not.toBeInTheDocument();
  });

  it("moves focus to each new question, and Back keeps the answers", async () => {
    const { user } = setup();
    await toPrice(user);
    expect(screen.getByLabelText(/^price/i)).toHaveFocus();
    await user.type(screen.getByLabelText(/^price/i), "30{Enter}");
    expect(screen.getByRole("heading", { name: "What kind of purchase is it?" })).toHaveFocus();

    await press(user, "Back");
    expect(screen.getByLabelText(/^price/i)).toHaveValue("30");
    await press(user, "Back");
    expect(screen.getByLabelText("What is it?")).toHaveValue("Lamp");
  });

  it("keeps a draft when closed, and starts fresh after a save", async () => {
    const { user } = setup();
    await toPrice(user);
    await press(user, "Close");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await start(user);
    expect(screen.getByLabelText(/^price/i)).toHaveFocus();

    await user.type(screen.getByLabelText(/^price/i), "30{Enter}");
    await press(user, "Entertainment");
    await press(user, "Yes, today");
    await press(user, "Continue");
    await press(user, "Buy");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await start(user);
    expect(screen.getByLabelText("What is it?")).toHaveValue("");
  });

  it("ignores the second half of a double-click, so no question is answered by accident", async () => {
    const { user } = setup();
    await toPrice(user);
    await user.type(screen.getByLabelText(/^price/i), "30{Enter}");
    await press(user, "Entertainment");
    fireEvent.click(screen.getByRole("button", { name: "Yes, today" }), { detail: 2 });
    expect(screen.getByRole("heading", { name: "Is this from today?" })).toBeInTheDocument();
  });

  it("records a skip with the right input and confirms what was saved", async () => {
    const { user, onRecord } = setup();
    await toDecide(user, { title: "Headphones", price: "100" });
    expect(screen.getByText("5h of work")).toBeInTheDocument();
    await press(user, "Skip");

    expect(onRecord).toHaveBeenCalledExactlyOnceWith({
      title: "Headphones",
      priceMinor: 10000,
      currency: "USD",
      tagId: "t-fun",
      outcome: "skip",
    });
    expect(screen.getByRole("status")).toHaveTextContent(/saved/i);
  });

  it("records a buy", async () => {
    const { user, onRecord } = setup();
    await toDecide(user, { price: "12.50", tag: "Food" });
    await press(user, "Buy");
    expect(onRecord).toHaveBeenCalledWith(expect.objectContaining({ priceMinor: 1250, outcome: "buy" }));
    expect(screen.getByRole("status")).toHaveTextContent(/spent/i);
  });

  it("stays open with the answers and shows the error when saving fails", async () => {
    const { user } = setup({ onRecord: () => fail("Browser storage is full.") });
    await toDecide(user);
    await press(user, "Buy");
    expect(screen.getByRole("alert")).toHaveTextContent("Browser storage is full.");
    expect(screen.getByText("Lamp · $30.00 · Entertainment")).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("says what the buttons record", async () => {
    const { user } = setup();
    await toDecide(user);
    expect(screen.getByText(/buy records what you spend/i)).toBeInTheDocument();
  });
});

describe("the title question", () => {
  it("does not move on while blank, and points at the field", async () => {
    const { user } = setup();
    await start(user);
    await user.type(screen.getByLabelText("What is it?"), "  {Enter}");
    expect(screen.getByLabelText("What is it?")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("What is it?")).toHaveAccessibleDescription("Say what it is first.");
  });
});

describe("the price question", () => {
  it("previews the hours, linked to the field rather than announced on every keystroke", async () => {
    const { user } = setup();
    await toPrice(user);
    await user.type(screen.getByLabelText(/^price/i), "100");
    expect(screen.getByLabelText(/^price/i)).toHaveAccessibleDescription(/5h of work/);
    expect(document.querySelector("[aria-live]")).toBeNull();
  });

  it("shows disposable hours with the usual hours beside them", async () => {
    const { user } = setup({ settings: withBills });
    await toPrice(user);
    await user.type(screen.getByLabelText(/^price/i), "100");
    expect(screen.getByLabelText(/^price/i)).toHaveAccessibleDescription(
      /10h of disposable income.*\$10\.00\/hour after bills.*5h of work/,
    );
  });

  it("calls the hours disposable income in the confirmation too", async () => {
    const { user } = setup({ settings: withBills });
    await toDecide(user);
    await press(user, "Skip");
    expect(screen.getByRole("status")).toHaveTextContent("of disposable income)");
  });

  it("refuses an invalid price, announces it again when repeated, and clears it on edit", async () => {
    const { user } = setup();
    await toPrice(user);
    const price = screen.getByLabelText(/^price/i);
    await user.type(price, "abc{Enter}");
    const message = () => within(screen.getByRole("alert")).getByText(/valid amount/i);
    const first = message();
    expect(price).toHaveAttribute("aria-invalid", "true");
    expect(price).toHaveAccessibleDescription(/valid amount/i);

    await user.type(price, "{Enter}");
    expect(message()).not.toBe(first);

    await user.type(price, "1");
    expect(price).not.toHaveAttribute("aria-invalid");
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
  });

  it("asks the parent to remember a new currency, and clears the typed price", async () => {
    const { user, onChangeCurrency } = setup();
    await toPrice(user);
    expect(screen.getByLabelText("Currency")).toHaveValue("USD");
    await user.type(screen.getByLabelText("Price (USD)"), "1500");
    await user.selectOptions(screen.getByLabelText("Currency"), "EUR");
    expect(onChangeCurrency).toHaveBeenCalledWith("EUR");
    expect(screen.getByLabelText(/^price/i)).toHaveValue("");
  });

  it("shows the error when the currency cannot be saved", async () => {
    const { user } = setup({ onChangeCurrency: () => fail("Browser storage is full.") });
    await toPrice(user);
    await user.selectOptions(screen.getByLabelText("Currency"), "EUR");
    expect(screen.getByRole("alert")).toHaveTextContent("Browser storage is full.");
  });

  it("records decisions in the chosen currency", async () => {
    const { user, onRecord } = setup({ settings: inEuros });
    await toDecide(user, { price: "15" });
    await press(user, "Skip");
    expect(onRecord).toHaveBeenCalledWith(expect.objectContaining({ currency: "EUR", priceMinor: 1500 }));
  });

  it.each([
    ["no settings", null, "USD"],
    ["no rate for the currency", { ...settings, activeCurrency: "EUR" } as Settings, "EUR"],
  ])("goes no further with %s, and links to Settings", async (_, noRate, currency) => {
    const { user } = setup({ settings: noRate });
    await toPrice(user);
    expect(screen.getByText(new RegExp(`hourly rate for ${currency}`))).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /settings/i })).toHaveAttribute("href", "/settings");
    expect(screen.getByLabelText("Currency")).toHaveValue(currency);
    await user.type(screen.getByLabelText(/^price/i), "5{Enter}");
    expect(screen.getByLabelText(/^price/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Continue" })).not.toBeInTheDocument();
  });
});

describe("the tag question", () => {
  const toTag = async (user: User) => {
    await toPrice(user);
    await user.type(screen.getByLabelText(/^price/i), "30{Enter}");
  };

  it("needs a tag before moving on", async () => {
    const { user } = setup();
    await toTag(user);
    await press(user, "Continue");
    expect(screen.getByRole("alert")).toHaveTextContent("Choose a tag");
    expect(screen.getByRole("group", { name: "Tag" })).toHaveAccessibleDescription(/choose a tag/i);
  });

  it("marks the picked tag when coming back", async () => {
    const { user } = setup();
    await toTag(user);
    await press(user, "Food");
    await press(user, "Back");
    expect(screen.getByRole("button", { name: "Food" })).toHaveAttribute("aria-pressed", "true");
  });

  it.each(["button", "Enter"])("adds a new tag with %s and uses it", async (how) => {
    const { user, onAddTag, onRecord } = setup();
    await toTag(user);
    await user.type(screen.getByLabelText("New tag"), how === "Enter" ? "Travel{Enter}" : "Travel");
    if (how === "button") await press(user, "Add tag");
    expect(onAddTag).toHaveBeenCalledExactlyOnceWith("Travel");
    await press(user, "Yes, today");
    await press(user, "Continue");
    await press(user, "Buy");
    expect(onRecord).toHaveBeenCalledWith(expect.objectContaining({ tagId: "t-new" }));
  });

  it("marks the new tag field when adding fails", async () => {
    const { user } = setup({ onAddTag: () => fail("That tag already exists.") });
    await toTag(user);
    await user.type(screen.getByLabelText("New tag"), "Food{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent(/already exists/i);
    expect(screen.getByLabelText("New tag")).toHaveAttribute("aria-invalid", "true");
  });
});

describe("the date question", () => {
  const toDate = async (user: User) => {
    await toPrice(user);
    await user.type(screen.getByLabelText(/^price/i), "30{Enter}");
    await press(user, "Entertainment");
    await press(user, "No, earlier");
  };

  it("records an earlier date, and offers no Wait for something already bought", async () => {
    const { user, onRecord } = setup();
    await toDate(user);
    await user.type(screen.getByLabelText("Date"), "2026-01-01");
    await press(user, "Continue");
    await press(user, "Continue");
    expect(screen.queryByRole("button", { name: "Wait" })).not.toBeInTheDocument();
    await press(user, "Buy");
    expect(onRecord).toHaveBeenCalledWith(expect.objectContaining({ date: "2026-01-01" }));
  });

  it.each([
    ["an empty date", ""],
    ["a future date", "2999-01-01"],
  ])("refuses %s", async (_, value) => {
    const { user } = setup();
    await toDate(user);
    if (value) await user.type(screen.getByLabelText("Date"), value);
    await press(user, "Continue");
    expect(screen.getByLabelText("Date")).toHaveAttribute("aria-invalid", "true");
  });
});

describe("the context question", () => {
  it("sends the picked chips", async () => {
    const { user, onRecord } = setup();
    await toContext(user);
    await press(user, "Phone");
    await press(user, "Bored");
    // A mark as well as colour, which high-contrast modes override.
    expect(screen.getByRole("button", { name: "Bored" })).toHaveTextContent("✓");
    expect(screen.getByRole("button", { name: "Happy" })).not.toHaveTextContent("✓");
    await press(user, "Continue");
    await press(user, "Skip");
    expect(onRecord).toHaveBeenCalledWith(
      expect.objectContaining({ context: { device: "phone", mood: "bored" } }),
    );
  });

  it("leaves context out when a chip is tapped off again", async () => {
    const { user, onRecord } = setup();
    await toContext(user);
    await press(user, "Home");
    await press(user, "Home");
    await press(user, "Continue");
    await press(user, "Buy");
    expect(onRecord.mock.calls[0][0]).not.toHaveProperty("context");
  });

  it("sends the chips with Wait too", async () => {
    const onWait = vi.fn(() => fail<never>("nope"));
    const { user } = setup({ onWait });
    await toContext(user);
    await press(user, "Social media");
    await press(user, "Continue");
    await press(user, "Wait");
    expect(onWait).toHaveBeenCalledWith(expect.objectContaining({ context: { source: "social" } }), 24);
  });
});

describe("Wait", () => {
  it("parks the item for the usual time without recording a decision", async () => {
    const onWait = parked();
    const { user, onRecord } = setup({ onWait });
    await toDecide(user);
    await press(user, "Wait");
    expect(onWait).toHaveBeenCalledWith(
      { title: "Lamp", priceMinor: 3000, currency: "USD", tagId: "t-fun" },
      24,
    );
    expect(onRecord).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent(/ask again in 24 hours/i);
  });

  it("offers 24 hours, 72 hours and 7 days, and waits for the chosen one", async () => {
    const onWait = parked();
    const { user } = setup({ onWait });
    await toDecide(user);
    const options = within(screen.getByLabelText("Wait for")).getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(["24 hours", "72 hours", "7 days"]);
    await user.selectOptions(screen.getByLabelText("Wait for"), "72 hours");
    await press(user, "Wait");
    expect(onWait).toHaveBeenCalledWith(expect.anything(), 72);
    expect(screen.getByRole("status")).toHaveTextContent(/ask again in 72 hours/i);
  });
});

describe("DecisionForm animations", () => {
  it.each([
    ["Skip", "skip"],
    ["Buy", "buy"],
    ["Wait", "wait"],
  ])("plays the %s animation after the choice is saved", async (button, kind) => {
    const { user, container } = setup({ onWait: parked() });
    await toDecide(user);
    expect(container.querySelector("[data-effect]")).toBeNull();
    await press(user, button);
    expect(container.querySelector("[data-effect]")).toHaveAttribute("data-effect", kind);
  });

  it("plays nothing when the entry is refused", async () => {
    const { user, container } = setup({ onRecord: () => fail("nope") });
    await toDecide(user);
    await press(user, "Skip");
    expect(container.querySelector("[data-effect]")).toBeNull();
  });

  it("does not move the goal for a skip that does not count toward it", async () => {
    const goal = { id: "g1", name: "Japan", targetMinor: 100000, since: "2026-06-01T00:00:00.000Z" };
    const { user, container } = setup({
      onRecord: vi.fn((input: DecisionInput) =>
        ok({ ...toDecision(input), createdAt: "2026-05-01T12:00:00.000Z" }),
      ),
      settings: { ...settings, goals: { USD: { items: [goal], selectedId: "g1" } } },
    });
    await toDecide(user);
    await press(user, "Skip");
    const bar = container.querySelector<HTMLElement>("[data-effect] .fx-fill")!;
    expect(bar.style.getPropertyValue("--to")).toBe("0");
  });
});
