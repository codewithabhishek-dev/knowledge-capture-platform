import { describe, expect, it } from "vitest";
import {
  extensionAuthorizationPath,
  getAuthRouteRedirect,
  isExpectedExtensionCallback,
  safeInternalPath,
  validateExtensionAuthorization,
} from "./auth-navigation";

const clientId = "a".repeat(32);
const state = "S".repeat(43);
const callback = `https://${clientId}.chromiumapp.org/`;

describe("safe authentication navigation", () => {
  it("redirects authenticated users away from public pages without allowing loops", () => {
    expect(getAuthRouteRedirect("/", new URLSearchParams(), true)).toBe("/app");
    expect(
      getAuthRouteRedirect(
        "/auth/login",
        new URLSearchParams("next=%2Fauth%2Fextension%3Fstate%3Dtest"),
        true,
      ),
    ).toBe("/auth/extension?state=test");
    expect(
      getAuthRouteRedirect("/auth/register", new URLSearchParams("next=%2Fauth%2Flogin"), true),
    ).toBe("/app");
    expect(
      getAuthRouteRedirect(
        "/auth/login",
        new URLSearchParams("next=https%3A%2F%2Fattacker.example"),
        true,
      ),
    ).toBe("/app");
  });

  it("redirects unauthenticated protected routes to login with a safe return path", () => {
    expect(getAuthRouteRedirect("/app/workspace", new URLSearchParams("tab=recent"), false)).toBe(
      "/auth/login?next=%2Fapp%2Fworkspace%3Ftab%3Drecent",
    );
    expect(
      getAuthRouteRedirect("/auth/extension", new URLSearchParams("state=test"), false),
    ).toBe("/auth/login?next=%2Fauth%2Fextension%3Fstate%3Dtest");
    expect(getAuthRouteRedirect("/", new URLSearchParams(), false)).toBeNull();
  });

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

  it("accepts a Firefox add-on id with its extensions.allizom.org callback and rejects mismatches", () => {
    const firefoxId = "knowledge-capture-dev@example.invalid";
    const firefoxCallback = `https://${"0".repeat(40)}.extensions.allizom.org/`;
    const search = new URLSearchParams({
      client_id: firefoxId,
      redirect_uri: firefoxCallback,
      response_type: "code",
      code_challenge: "C".repeat(43),
      code_challenge_method: "S256",
      state,
    });
    expect(validateExtensionAuthorization(search)).toBeNull();

    for (const bad of [
      "https://attacker.example/",
      `https://${clientId}.chromiumapp.org/`,
      "https://a.b.extensions.allizom.org/",
      "https://x.extensions.allizom.org.attacker.example/",
      "http://abc.extensions.allizom.org/",
      `${firefoxCallback}?x=1`,
    ]) {
      search.set("redirect_uri", bad);
      expect(validateExtensionAuthorization(search)).toContain("callback");
    }

    // A Chrome id must keep its own host, and an id of neither shape is refused.
    search.set("client_id", clientId);
    search.set("redirect_uri", firefoxCallback);
    expect(validateExtensionAuthorization(search)).toContain("callback");
    search.set("client_id", "not a valid id");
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
