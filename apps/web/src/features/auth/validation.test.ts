import { describe, expect, it } from "vitest";
import { EMPTY_VALUES, getPasswordStrength, validateForm } from "@/features/auth/validation";

describe("validateForm", () => {
  it("only checks email and password when signing in", () => {
    const errors = validateForm("signin", { ...EMPTY_VALUES, email: "a@b.co", password: "x" });
    expect(errors).toEqual({});
  });

  it("flags every empty field when signing up", () => {
    const errors = validateForm("signup", EMPTY_VALUES);
    expect(Object.keys(errors).sort()).toEqual(["email", "fullName", "password"]);
  });

  it("rejects malformed emails and short sign-up passwords", () => {
    const errors = validateForm("signup", {
      fullName: "Ada",
      email: "not-an-email",
      password: "short",
      workspaceName: "",
    });
    expect(errors.email).toMatch(/valid email/i);
    expect(errors.password).toMatch(/at least 8/i);
  });
});

it("rejects an over-long optional workspace name but accepts none", () => {
  const base = { ...EMPTY_VALUES, fullName: "Ada", email: "a@b.co", password: "password123" };
  expect(validateForm("signup", base)).toEqual({});
  expect(validateForm("signup", { ...base, workspaceName: "x".repeat(61) }).workspaceName).toBeDefined();
});

describe("getPasswordStrength", () => {
  it("grows with length and character variety", () => {
    expect(getPasswordStrength("").label).toBe("Too short");
    expect(getPasswordStrength("abc").label).toBe("Too short");
    expect(getPasswordStrength("abcdefgh").label).toBe("Weak");
    expect(getPasswordStrength("abcdefg1").label).toBe("Weak");
    expect(getPasswordStrength("Abcdefg1").label).toBe("Fair");
    expect(getPasswordStrength("Abcdefghijk1").label).toBe("Good");
    expect(getPasswordStrength("Abcdefghijk1!").label).toBe("Strong");
  });
});
