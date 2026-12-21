/** Rejects with `TimeoutError` when `promise` has not settled within `ms`; the work itself is not cancelled. */
export class TimeoutError extends Error {
  constructor() {
    super("The operation timed out.");
    this.name = "TimeoutError";
  }
}

export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError()), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}
