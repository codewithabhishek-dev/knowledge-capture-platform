import { useEffect, useState } from "react";
import { BookMarkedIcon, MonitorIcon, MoonIcon, SunIcon } from "./icons";
import { CaptureScreen } from "./capture-screen";
import { ConnectScreen } from "./connect-screen";
import { useTheme } from "./use-theme";
import { worker } from "./worker";

// "unreachable": the status check failed (offline, server down), so we do not know yet; the
// user is not shown the sign-in screen as if they had been signed out.
type Auth = "checking" | "connected" | "disconnected" | "unreachable";

const THEME_ICONS = { system: MonitorIcon, light: SunIcon, dark: MoonIcon } as const;
const WORKSPACE_URL = new URL(
  "/app",
  import.meta.env.VITE_WEB_APP_URL ?? "http://localhost:3000",
).toString();

// The right-click menu opens this page with ?capture=<id>; the toolbar popup has no parameter.
const pendingId = new URLSearchParams(window.location.search).get("capture") ?? undefined;

export function App() {
  const [auth, setAuth] = useState<Auth>("checking");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { preference, cycle } = useTheme();
  const ThemeIcon = THEME_ICONS[preference];

  function checkStatus() {
    setAuth("checking");
    setError("");
    worker
      .authStatus()
      .then((status) => setAuth(status.connected ? "connected" : "disconnected"))
      .catch((cause: Error) => {
        setError(cause.message);
        setAuth("unreachable");
      });
  }

  useEffect(checkStatus, []);

  async function connect() {
    setBusy(true);
    setError("");
    try {
      const status = await worker.connect();
      setAuth(status.connected ? "connected" : "disconnected");
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    setError("");
    try {
      await worker.disconnect();
      setAuth("disconnected");
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="popup">
      <header className="header">
        <span className="brand">
          <span className="brand-mark"><BookMarkedIcon /></span>
          Knowledge Capture
        </span>
        <span className="header-actions">
          {auth === "connected" && (
            <button type="button" className="button button-ghost button-xs" onClick={() => void disconnect()} disabled={busy}>
              {busy ? "Disconnecting..." : "Disconnect"}
            </button>
          )}
          <button
            type="button"
            className="icon-button"
            onClick={cycle}
            aria-label={`Theme: ${preference}. Switch theme`}
            title={`Theme: ${preference}`}
          >
            <ThemeIcon />
          </button>
        </span>
      </header>

      {auth === "checking" && <p className="hint" role="status">Checking account connection...</p>}
      {auth === "unreachable" && (
        <button type="button" className="button button-outline" onClick={checkStatus}>
          Try again
        </button>
      )}
      {auth === "disconnected" && <ConnectScreen busy={busy} onConnect={() => void connect()} />}
      {auth === "connected" && (
        <>
          <p className="status"><span className="status-dot" aria-hidden="true" /> Connected</p>
          <a className="button button-outline" href={WORKSPACE_URL} target="_blank" rel="noreferrer">
            Open your workspace
          </a>
          <CaptureScreen pendingId={pendingId} onSignedOut={() => { setError("Your session ended. Connect again to keep capturing."); setAuth("disconnected"); }} />
        </>
      )}
      {error && <p className="notice notice-error" role="alert">{error}</p>}
    </main>
  );
}
