import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createBackup } from "@/lib/backup";
import { ok } from "@/lib/result";
import { BackupPanel } from "./BackupPanel";

const text = createBackup(
  { settings: null, tags: [{ id: "t1", name: "Food" }], decisions: [], waiting: [] },
  new Date("2026-07-01T00:00:00.000Z"),
);
const file = (content: string) => new File([content], "save.json", { type: "application/json" });

function setup(withExport = true) {
  const onExport = vi.fn(() => ok(text));
  const onImport = vi.fn(() => ok(undefined));
  render(<BackupPanel onExport={withExport ? onExport : undefined} onImport={onImport} />);
  return { user: userEvent.setup(), onExport, onImport };
}

describe("BackupPanel", () => {
  afterEach(() => vi.restoreAllMocks());

  it("downloads a save file", async () => {
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const { user, onExport } = setup();
    await user.click(screen.getByRole("button", { name: "Download save file" }));
    expect(onExport).toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
  });

  it("offers no download when there is nothing to export", () => {
    setup(false);
    expect(screen.queryByRole("button", { name: "Download save file" })).toBeNull();
  });

  it("replaces data only after confirmation", async () => {
    const { user, onImport } = setup();
    await user.upload(screen.getByLabelText("Upload a save file"), file(text));
    expect(await screen.findByRole("button", { name: "Replace my data" })).toBeInTheDocument();
    expect(onImport).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Replace my data" }));
    expect(onImport).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Your save file was restored.")).toBeInTheDocument();
  });

  it("keeps the data on cancel", async () => {
    const { user, onImport } = setup();
    await user.upload(screen.getByLabelText("Upload a save file"), file(text));
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(onImport).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Replace my data" })).toBeNull();
  });

  it("focuses Cancel, which is described by the warning, and closes on Escape", async () => {
    const { user, onImport } = setup();
    await user.upload(screen.getByLabelText("Upload a save file"), file(text));
    const cancel = await screen.findByRole("button", { name: "Cancel" });
    expect(cancel).toHaveFocus();
    expect(cancel).toHaveAccessibleDescription(/replace everything/);
    await user.keyboard("{Escape}");
    expect(onImport).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Replace my data" })).toBeNull();
  });

  it("explains a bad file", async () => {
    const { user } = setup();
    await user.upload(screen.getByLabelText("Upload a save file"), file("nope"));
    expect(await screen.findByText(/not a Time-Cost save file/)).toBeInTheDocument();
  });
});
