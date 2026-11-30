import { describe, expect, it } from "vitest";
import {
  extensionAuthorizationPath,
  isExpectedExtensionCallback,
  safeInternalPath,
  validateExtensionAuthorization,
} from "./auth-navigation";

const clientId = "a".repeat(32);
const state = "S".repeat(43);
const callback = `https://${clientId}.chromiumapp.org/`;

describe("safe authentication navigation", () => {
  it("keeps a local return path and rejects external destinations", () => {
    expect(safeInternalPath("/app?tab=recent#top")).toBe("/app?tab=recent#top");
    expect(safeInternalPath("https://attacker.example/redirect")).toBe("/app");
    expect(safeInternalPath("//attacker.example/redirect")).toBe("/app");
    expect(safeInternalPath("/\\\\attacker.example")).toBe("/app");
  });

  it("preserves only recognized extension authorization parameters", () => {
    const search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: callback,
      response_type: "code",
      code_challenge: "C".repeat(43),
      code_challenge_method: "S256",
      state,
      scope: "capture:read",
      arbitrary: "ignored",
    });

    const path = extensionAuthorizationPath(search);

    expect(path).toContain("/auth/extension?");
    expect(path).toContain("state=");
    expect(path).not.toContain("arbitrary");
  });

  it("accepts only S256 requests with the matching Chrome callback", () => {
    const search = new URLSearchParams({
      client_id: clientId,
      redirect_uri: callback,
      response_type: "code",
      code_challenge: "C".repeat(43),
      code_challenge_method: "S256",
      state,
    });

    expect(validateExtensionAuthorization(search)).toBeNull();
    search.set("redirect_uri", "https://attacker.example/callback");
    expect(validateExtensionAuthorization(search)).toContain("callback");
    search.set("redirect_uri", callback);
    search.set("code_challenge_method", "plain");
    expect(validateExtensionAuthorization(search)).toContain("invalid");
  });

  it("checks callback origin, path, and original state", () => {
    expect(
      isExpectedExtensionCallback(`${callback}?code=abc&state=${state}`, callback, state),
    ).toBe(true);
    expect(
      isExpectedExtensionCallback(`${callback}?code=abc&state=wrong`, callback, state),
    ).toBe(false);
    expect(
      isExpectedExtensionCallback(`https://attacker.example/?state=${state}`, callback, state),
    ).toBe(false);
  });
});
