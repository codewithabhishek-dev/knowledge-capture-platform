export type PkceChallenge = {
  codeVerifier: string;
  codeChallenge: string;
  state: string;
};

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export async function generatePkce(cryptoApi: Crypto = crypto): Promise<PkceChallenge> {
  const verifierBytes = cryptoApi.getRandomValues(new Uint8Array(32));
  const stateBytes = cryptoApi.getRandomValues(new Uint8Array(32));
  const codeVerifier = base64UrlEncode(verifierBytes);
  const digest = await cryptoApi.subtle.digest("SHA-256", new TextEncoder().encode(codeVerifier));

  return {
    codeVerifier,
    codeChallenge: base64UrlEncode(new Uint8Array(digest)),
    state: base64UrlEncode(stateBytes),
  };
}

export function authorizationCodeFromCallback(
  callbackUrl: string,
  redirectUri: string,
  expectedState: string,
): string {
  const callback = new URL(callbackUrl);
  const expected = new URL(redirectUri);
  if (
    callback.origin !== expected.origin ||
    callback.pathname !== expected.pathname ||
    callback.searchParams.getAll("state").length !== 1 ||
    callback.searchParams.get("state") !== expectedState
  ) {
    throw new Error("The extension authorization response could not be verified.");
  }
  if (callback.searchParams.get("error")) {
    throw new Error("Extension access was not approved.");
  }

  if (callback.searchParams.getAll("code").length !== 1) {
    throw new Error("The extension authorization response could not be verified.");
  }
  const code = callback.searchParams.get("code");
  if (!code) {
    throw new Error("The extension authorization response did not include a code.");
  }
  return code;
}
