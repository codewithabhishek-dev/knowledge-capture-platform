import { describe, expect, it } from "vitest";
import { validateWorkspaceForm } from "./validation";

describe("validateWorkspaceForm", () => {
  it("requires a name after trimming", () => {
    expect(validateWorkspaceForm("   ", "").name).toBeDefined();
    expect(validateWorkspaceForm("Reading", "")).toEqual({});
  });

  it("enforces the backend length limits", () => {
    expect(validateWorkspaceForm("a".repeat(151), "").name).toBeDefined();
    expect(validateWorkspaceForm("a", "b".repeat(2001)).description).toBeDefined();
  });
});
