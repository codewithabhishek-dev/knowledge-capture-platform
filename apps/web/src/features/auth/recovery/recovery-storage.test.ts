import { describe, expect, it } from "vitest";
import { maskEmail, parseRecoveryRequest, secondsUntilResend } from "@/features/auth/recovery/recovery-storage";

describe("maskEmail", () => {
  it("keeps two characters and the domain", () => {
    expect(maskEmail("ada.lovelace@example.com")).toBe("ad••••••••••@example.com");
  });
  it("still hides short local parts", () => {
    expect(maskEmail("a@x.io")).toBe("•••@x.io");
  });
  it("returns text without an @ unchanged", () => {
    expect(maskEmail("nope")).toBe("nope");
  });
});

describe("secondsUntilResend", () => {
  it("counts down from 60 and bottoms out at 0", () => {
    expect(secondsUntilResend(1_000, 1_000)).toBe(60);
    expect(secondsUntilResend(1_000, 21_500)).toBe(40);
    expect(secondsUntilResend(1_000, 100_000)).toBe(0);
  });
  it("never exceeds 60 for a timestamp in the future", () => {
    expect(secondsUntilResend(50_000, 1_000)).toBe(60);
  });
});

describe("parseRecoveryRequest", () => {
  it("accepts a well-formed value", () => {
    expect(parseRecoveryRequest('{"email":"a@b.co","sentAt":5}')).toEqual({ email: "a@b.co", sentAt: 5 });
  });
  it.each(["", "not json", "null", '{"email":"","sentAt":1}', '{"email":"a@b.co"}'])("rejects %j", (raw) => {
    expect(parseRecoveryRequest(raw)).toBeNull();
  });
});
