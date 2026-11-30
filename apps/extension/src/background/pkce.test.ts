import { describe, expect, it } from "vitest";
import { authorizationCodeFromCallback, generatePkce } from "./pkce";

describe("extension PKCE", () => {
  it("generates verifier, S256 challenge, and state with cryptographic random bytes", async () => {
    const result = await generatePkce();
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(result.codeVerifier),
    );
    const expected = btoa(String.fromCharCode(...new Uint8Array(digest)))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");

    expect(result.codeVerifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.state).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.codeChallenge).toBe(expected);
  });

  it("requires one matching state before returning the callback code", () => {
    const redirectUri = "https://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.chromiumapp.org/";
    const state = "S".repeat(43);

    expect(
      authorizationCodeFromCallback(
        `${redirectUri}?code=one-time-code&state=${state}`,
        redirectUri,
        state,
      ),
    ).toBe("one-time-code");
    expect(() =>
      authorizationCodeFromCallback(
        `${redirectUri}?code=one-time-code&state=${state}&state=attacker`,
        redirectUri,
        state,
      ),
    ).toThrow(/could not be verified/);
    expect(() =>
      authorizationCodeFromCallback(
        `${redirectUri}?error=access_denied&state=${state}`,
        redirectUri,
        state,
      ),
    ).toThrow(/not approved/);
  });
});
