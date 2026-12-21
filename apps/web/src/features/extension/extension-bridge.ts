// The website talks to the installed extension through Chrome external messaging. Pairing keeps
// every secret inside the extension: it exposes only the public half of its PKCE pair, the
// website gets an authorization code for the signed-in user from the backend, and the extension
// exchanges that code itself (see `connectExtension`). No token ever crosses this channel.
// The extension only answers its configured website origin (`externally_connectable`).

// Chrome extension ids are 32 letters a-p; a wrong id would only message nothing, but fail early.
const EXTENSION_ID_PATTERN = /^[a-p]{32}$/;

// A status check is local and fast; the connect step also makes a backend request.
const CHECK_TIMEOUT_MS = 5_000;
const CONNECT_TIMEOUT_MS = 20_000;

// Chrome's wording when no extension with that id is installed, disabled, or not listening.
const UNREACHABLE_ERROR = /receiving end does not exist|could not establish connection|not found|not installed/i;

export const EXTENSION_UNREACHABLE_MESSAGE =
  "We could not reach the extension. Make sure it is installed and enabled in this Chrome profile.";

type ExtensionReply<T> = { data?: T; error?: string; code?: string };

type ChromeRuntime = {
  lastError?: { message?: string };
  sendMessage(id: string, message: unknown, callback: (reply?: ExtensionReply<unknown>) => void): void;
};

/** `unreachable`: not installed or disabled. `timeout`/`failed`: it may be installed but did not answer properly. */
export class ExtensionMessageError extends Error {
  constructor(
    readonly kind: "unreachable" | "timeout" | "failed" | "account_mismatch",
    message: string,
  ) {
    super(message);
  }
}

export type ExtensionProbe =
  | { status: "unreachable" }
  | { status: "disconnected" }
  | { status: "connected"; userId: string }
  | { status: "error"; message: string };

export type PairingRequest = {
  client_id: string;
  redirect_uri: string;
  code_challenge: string;
  state: string;
};

function sendToExtension<T>(message: unknown, timeoutMs: number): Promise<T> {
  const extensionId = process.env.NEXT_PUBLIC_EXTENSION_ID ?? "";
  const runtime = (window as { chrome?: { runtime?: ChromeRuntime } }).chrome?.runtime;
  // Chrome only exposes `runtime.sendMessage` to this page when the extension is installed.
  if (!runtime?.sendMessage || !EXTENSION_ID_PATTERN.test(extensionId)) {
    return Promise.reject(new ExtensionMessageError("unreachable", EXTENSION_UNREACHABLE_MESSAGE));
  }

  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new ExtensionMessageError("timeout", "The extension did not answer in time. Please try again.")),
      timeoutMs,
    );
    runtime.sendMessage(extensionId, message, (reply) => {
      clearTimeout(timer);
      const lastError = runtime.lastError?.message;
      if (lastError) {
        const kind = UNREACHABLE_ERROR.test(lastError) ? "unreachable" : "failed";
        return reject(
          new ExtensionMessageError(kind, kind === "unreachable" ? EXTENSION_UNREACHABLE_MESSAGE : lastError),
        );
      }
      if (!reply) return reject(new ExtensionMessageError("failed", "The extension sent no reply."));
      if (reply.error) {
        const kind = reply.code === "account_mismatch" ? "account_mismatch" : "failed";
        return reject(new ExtensionMessageError(kind, reply.error));
      }
      resolve(reply.data as T);
    });
  });
}

/** Whether the extension is reachable and who it is connected as (never throws). */
export async function probeExtension(): Promise<ExtensionProbe> {
  try {
    const data = await sendToExtension<{ connected: boolean; user_id?: string }>(
      { type: "CHECK_CONNECTION" },
      CHECK_TIMEOUT_MS,
    );
    if (data.connected && data.user_id) return { status: "connected", userId: data.user_id };
    return { status: "disconnected" };
  } catch (error) {
    if (error instanceof ExtensionMessageError && error.kind === "unreachable") return { status: "unreachable" };
    return { status: "error", message: error instanceof Error ? error.message : "The extension check failed." };
  }
}

/**
 * Pairs the extension with `userId`, the signed-in website user. `authorize` exchanges the
 * extension's public PKCE half for a short-lived single-use authorization code bound to the
 * website session (the backend decides the user). Rejects with kind `account_mismatch` when the
 * extension belongs to someone else and `replace` was not confirmed.
 */
export async function connectExtension(options: {
  userId: string;
  replace: boolean;
  authorize: (request: PairingRequest) => Promise<string>;
}): Promise<void> {
  const request = await sendToExtension<PairingRequest>(
    { type: "PREPARE_CONNECT", userId: options.userId, replace: options.replace },
    CHECK_TIMEOUT_MS,
  );
  const code = await options.authorize(request);
  const result = await sendToExtension<{ connected: boolean }>(
    { type: "CONNECT_ACCOUNT", code, state: request.state },
    CONNECT_TIMEOUT_MS,
  );
  if (!result.connected) throw new ExtensionMessageError("failed", "The extension was not connected.");
}
