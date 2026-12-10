// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfirmDeleteDialog } from "./confirm-delete-dialog";

function setup(props: Partial<React.ComponentProps<typeof ConfirmDeleteDialog>> = {}) {
  const onConfirm = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <ConfirmDeleteDialog
      open
      onOpenChange={onOpenChange}
      title="Delete this thing?"
      description="It will be gone."
      confirmLabel="Delete thing"
      isPending={false}
      error={null}
      onConfirm={onConfirm}
      {...props}
    />,
  );
  return { onConfirm, onOpenChange };
}

afterEach(cleanup);

describe("ConfirmDeleteDialog", () => {
  it("confirms only when the destructive button is pressed", () => {
    const { onConfirm } = setup();
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete thing" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("disables both buttons and shows progress while pending", () => {
    setup({ isPending: true });
    expect((screen.getByRole("button", { name: "Deleting..." }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("announces an error without closing", () => {
    const { onOpenChange } = setup({ error: new Error("Workspace contains captures") });
    expect(screen.getByRole("alert").textContent).toBe("Workspace contains captures");
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("reports closing through Cancel", () => {
    const { onOpenChange } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
