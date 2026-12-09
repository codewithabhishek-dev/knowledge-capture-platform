/**
 * Lets one async action run at a time. A second call made while the first is still running (a
 * double click, a repeated key event) is ignored. React state cannot do this: two clicks in the
 * same frame both see the old "not saving" state, so the guard must be a plain variable.
 */
export function createSingleFlight() {
  let running = false;
  return async function run<T>(action: () => Promise<T>): Promise<T | undefined> {
    if (running) return undefined;
    running = true;
    try {
      return await action();
    } finally {
      running = false; // a failed action can be retried
    }
  };
}
