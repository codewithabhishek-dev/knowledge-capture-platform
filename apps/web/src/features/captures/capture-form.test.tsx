// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Workspace } from "@knowledge-capture/shared";
import { CaptureForm } from "./capture-form";

// The tag field loads tags itself; this test is only about the workspace field.
vi.mock("@/features/captures/tag-field", () => ({ TagField: () => null }));

const workspace = { id: "w1", name: "Research", is_default: true } as Workspace;

function renderForm(defaultWorkspaceId: string) {
  render(
    <CaptureForm workspaces={[workspace]} defaultWorkspaceId={defaultWorkspaceId} onSubmit={vi.fn()}>
      <button type="submit">Save</button>
    </CaptureForm>,
  );
}

afterEach(cleanup);

describe("CaptureForm workspace field", () => {
  it("is not described or invalid before submitting", () => {
    renderForm("w1");
    const trigger = screen.getByRole("combobox", { name: "Workspace" });

    expect(trigger.getAttribute("aria-invalid")).toBeNull();
    expect(trigger.getAttribute("aria-describedby")).toBeNull();
  });

  it("points to its announced error when no workspace is chosen", () => {
    renderForm(""); // workspaces not loaded or none selected
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "A title" } });
    fireEvent.change(screen.getByLabelText("Content"), { target: { value: "Some text" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    const trigger = screen.getByRole("combobox", { name: "Workspace" });
    const error = screen.getAllByRole("alert").find((el) => el.id === "capture-workspace-error");

    expect(error).toBeDefined();
    expect(trigger.getAttribute("aria-invalid")).toBe("true");
    expect(trigger.getAttribute("aria-describedby")).toBe("capture-workspace-error");
  });
});
