import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ok } from "@/lib/result";
import { TagsPanel } from "./TagsPanel";

const tags = [{ id: "t1", name: "Food" }, { id: "t2", name: "Fun" }];

function setup() {
  const onRename = vi.fn(() => ok(tags[0]));
  const onDelete = vi.fn(() => ok(undefined));
  render(<TagsPanel tags={tags} uses={new Map([["t1", 2]])} onRename={onRename} onDelete={onDelete} />);
  return { user: userEvent.setup(), onRename, onDelete };
}

describe("TagsPanel", () => {
  it("renames a tag", async () => {
    const { user, onRename } = setup();
    await user.click(screen.getByRole("button", { name: "Rename Food" }));
    await user.clear(screen.getByLabelText("New name for Food"));
    await user.type(screen.getByLabelText("New name for Food"), "Groceries{Enter}");
    expect(onRename).toHaveBeenCalledWith("t1", "Groceries");
  });

  it("asks where to move purchases before deleting a used tag", async () => {
    const { user, onDelete } = setup();
    await user.click(screen.getByRole("button", { name: "Delete Food" }));
    expect(onDelete).not.toHaveBeenCalled();
    await user.selectOptions(screen.getByLabelText("Move 2 decisions to"), "t2");
    await user.click(screen.getByRole("button", { name: "Delete tag" }));
    expect(onDelete).toHaveBeenCalledWith("t1", "t2");
  });

  it("confirms deleting an unused tag", async () => {
    const { user, onDelete } = setup();
    await user.click(screen.getByRole("button", { name: "Delete Fun" }));
    await user.click(screen.getByRole("button", { name: "Delete tag" }));
    expect(onDelete).toHaveBeenCalledWith("t2", undefined);
  });
});
