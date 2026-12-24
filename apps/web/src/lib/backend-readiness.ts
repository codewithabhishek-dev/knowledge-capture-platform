import { API_URL } from "@/lib/api-url";

// The backend host (Render free web service) sleeps when idle and needs up to about a minute to
// start. A health request is what wakes it. Only this GET is ever retried.

/** Total wait before giving up: about twice a normal cold start. */
export const WAKE_TIMEOUT_MS = 120_000;
// The host can hold a request open while it starts, so one attempt is allowed to take a while.
const ATTEMPT_TIMEOUT_MS = 30_000;
// A healthy backend answers well within this; anything slower is reported as waking.
const SLOW_RESPONSE_MS = 3_000;
const FIRST_RETRY_MS = 1_000;
const MAX_RETRY_MS = 10_000;
// Far below the host's 15 minute idle limit; spares a second check right after a successful one.
const READY_TTL_MS = 60_000;
// For signed-in requests: any answer within this window proves the host is still awake (it sleeps
// after 15 idle minutes), so an active session sends no health checks at all.
const IDLE_LIMIT_MS = 10 * 60_000;

export type ReadinessPhase = "checking" | "waking";
export type UnavailableReason = "timeout" | "offline" | "unavailable";

const MESSAGES: Record<UnavailableReason, string> = {
  timeout: "Our server is taking longer than expected. Please try again.",
  offline: "You appear to be offline. Check your connection and try again.",
  unavailable: "Our server is unavailable right now. Please try again later.",
};

export class BackendUnavailableError extends Error {
  constructor(readonly reason: UnavailableReason) {
    super(MESSAGES[reason]);
    this.name = "BackendUnavailableError";
  }
}

interface WakeRun {
  controller: AbortController;
  phase: ReadinessPhase;
  listeners: Set<(phase: ReadinessPhase) => void>;
  waiters: number;
  promise: Promise<void>;
}

// Every caller shares one run, so parallel callers never start a second series of requests.
let currentRun: WakeRun | null = null;
let readyAt: number | null = null;

/** What signed-in screens show about the backend. */
export type BackendState =
  | { status: "ok" }
  | { status: "waking" }
  | { status: "unavailable"; message: string };

const OK: BackendState = { status: "ok" };
const WAKING: BackendState = { status: "waking" };

let state: BackendState = OK;
// Set after a failed wake-up: later requests fail at once, so polling cannot restart it forever.
let failure: BackendUnavailableError | null = null;
const stateListeners = new Set<() => void>();

function publish(next: BackendState): void {
  if (state === next) return;
  state = next;
  stateListeners.forEach((listener) => listener());
}

export const getBackendState = (): BackendState => state;

export function subscribeBackendState(listener: () => void): () => void {
  stateListeners.add(listener);
  return () => stateListeners.delete(listener);
}

/** The backend answered, so it is awake. */
export function noteBackendResponse(): void {
  readyAt = Date.now();
  failure = null;
  publish(OK);
}

/** A request got no answer or a gateway error: check again before sending the next one. */
export function noteBackendFailure(): void {
  readyAt = null;
}

export function isBackendRecentlyReady(): boolean {
  return readyAt !== null && Date.now() - readyAt < IDLE_LIMIT_MS;
}

/**
 * waitForBackend for signed-in requests: publishes the state for the UI and, once a wake-up has
 * failed, rejects at once until retryBackend() is called.
 */
export async function requireBackend(): Promise<void> {
  if (failure) throw failure;
  if (isBackendRecentlyReady()) return;
  try {
    await waitForBackend({
      onPhase: (phase) => {
        if (phase === "waking") publish(WAKING);
      },
    });
  } catch (error) {
    if (error instanceof BackendUnavailableError) {
      // Offline costs no request to re-check, and must recover by itself when the network returns.
      if (error.reason !== "offline") failure = error;
      publish({ status: "unavailable", message: error.message });
    }
    throw error;
  }
}

/** The user's "Try again" after a failed wake-up. */
export function retryBackend(): Promise<void> {
  failure = null;
  publish(WAKING);
  return requireBackend();
}

export function resetBackendReadiness(): void {
  currentRun?.controller.abort();
  currentRun = null;
  readyAt = null;
  failure = null;
  publish(OK);
}

function setPhase(run: WakeRun, phase: ReadinessPhase): void {
  if (run.phase === phase) return;
  run.phase = phase;
  run.listeners.forEach((listener) => listener(phase));
}

/** "ready", "retry" (asleep or temporarily failing) or "unavailable" (retrying will not help). */
async function checkHealth(signal: AbortSignal, timeoutMs: number) {
  const attempt = new AbortController();
  const abort = () => attempt.abort();
  signal.addEventListener("abort", abort);
  const timer = setTimeout(abort, timeoutMs);
  try {
    const response = await fetch(`${API_URL}/health`, { cache: "no-store", signal: attempt.signal });
    if (response.ok) {
      // A host's "starting up" page can also answer 200, so the body is checked.
      const body = await response.json().catch(() => null);
      return body?.status === "ok" ? "ready" : "retry";
    }
    const temporary = response.status >= 500 || response.status === 408 || response.status === 429;
    return temporary ? "retry" : "unavailable";
  } catch {
    // Network failure, timeout, or a gateway error page without CORS headers.
    return "retry";
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done);
  });
}

async function wake(run: WakeRun): Promise<void> {
  const { signal } = run.controller;
  const deadline = Date.now() + WAKE_TIMEOUT_MS;
  const slow = setTimeout(() => setPhase(run, "waking"), SLOW_RESPONSE_MS);
  try {
    let delay = FIRST_RETRY_MS;
    while (!signal.aborted && Date.now() < deadline) {
      if (navigator.onLine === false) throw new BackendUnavailableError("offline");
      const result = await checkHealth(signal, Math.min(ATTEMPT_TIMEOUT_MS, deadline - Date.now()));
      if (result === "ready") {
        noteBackendResponse();
        return;
      }
      if (result === "unavailable") throw new BackendUnavailableError("unavailable");
      if (signal.aborted) return;
      setPhase(run, "waking");
      await sleep(Math.max(0, Math.min(delay, deadline - Date.now())), signal);
      delay = Math.min(delay * 2, MAX_RETRY_MS);
    }
    if (!signal.aborted) throw new BackendUnavailableError("timeout");
  } finally {
    clearTimeout(slow);
  }
}

function startRun(): WakeRun {
  const run: WakeRun = {
    controller: new AbortController(),
    phase: "checking",
    listeners: new Set(),
    waiters: 0,
    promise: Promise.resolve(),
  };
  run.promise = wake(run).finally(() => {
    if (currentRun === run) currentRun = null;
  });
  return run;
}

/**
 * Resolves once the backend answers its health check. Rejects with BackendUnavailableError, or
 * with an AbortError when `signal` is aborted. Requests stop when no caller is waiting any more.
 */
export function waitForBackend({
  signal,
  onPhase,
}: { signal?: AbortSignal; onPhase?: (phase: ReadinessPhase) => void } = {}): Promise<void> {
  const aborted = () => new DOMException("The wait was cancelled.", "AbortError");
  if (signal?.aborted) return Promise.reject(aborted());
  if (readyAt !== null && Date.now() - readyAt < READY_TTL_MS) return Promise.resolve();

  const run = (currentRun ??= startRun());
  const listener = (phase: ReadinessPhase) => onPhase?.(phase);
  run.waiters += 1;
  run.listeners.add(listener);
  listener(run.phase);

  return new Promise((resolve, reject) => {
    function leave() {
      signal?.removeEventListener("abort", cancel);
      run.listeners.delete(listener);
      run.waiters -= 1;
    }
    function cancel() {
      leave();
      if (run.waiters === 0) {
        run.controller.abort();
        if (currentRun === run) currentRun = null;
      }
      reject(aborted());
    }
    signal?.addEventListener("abort", cancel);
    run.promise.then(
      () => {
        if (signal?.aborted) return;
        leave();
        resolve();
      },
      (error: unknown) => {
        if (signal?.aborted) return;
        leave();
        reject(error);
      },
    );
  });
}
