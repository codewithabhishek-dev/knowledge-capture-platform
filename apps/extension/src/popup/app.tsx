import { useEffect, useState } from "react";
import { MonitorIcon, MoonIcon, SunIcon } from "./icons";
import { BrandMark } from "./brand-mark";
import { CaptureScreen } from "./capture-screen";
import { ConnectScreen } from "./connect-screen";
import { HostAccessScreen } from "./host-access-screen";
import { hasApiHostAccess, requestApiHostAccess } from "./host-access";
import { useTheme } from "./use-theme";
import { worker } from "./worker";

// "unreachable": the status check failed (offline, server down), so we do not know yet; the
// user is not shown the sign-in screen as if they had been signed out.
// "needs-access": the browser has not granted the API origin (Firefox), so no request can succeed.
type Auth = "checking" | "connected" | "disconnected" | "unreachable" | "needs-access";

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

  async function checkStatus() {
    setAuth("checking");
    setError("");
    if (!(await hasApiHostAccess())) {
      setAuth("needs-access");
      return;
    }
    try {
      const status = await worker.authStatus();
      setAuth(status.connected ? "connected" : "disconnected");
    } catch (cause) {
      setError((cause as Error).message);
      setAuth("unreachable");
    }
  }

  useEffect(() => {
    void checkStatus();
  }, []);

  // Runs straight from the click, because browsers only show the permission prompt for a user gesture.
  async function grantAccess() {
    setBusy(true);
    setError("");
    try {
      if (await requestApiHostAccess()) {
        await checkStatus();
      } else {
        setError("Access was not granted, so the extension cannot reach Knowledge Capture.");
      }
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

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
          <BrandMark />
          <span>
            Knowledge <span className="brand-accent">Capture</span>
          </span>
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

      {auth === "checking" && (
        <div className="loader" role="status">
          <BrandMark animated />
          <p className="hint">Checking account connection...</p>
        </div>
      )}
      {auth === "unreachable" && (
        <button type="button" className="button button-outline" onClick={() => void checkStatus()}>
          Try again
        </button>
      )}
      {auth === "needs-access" && <HostAccessScreen busy={busy} onGrant={() => void grantAccess()} />}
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
