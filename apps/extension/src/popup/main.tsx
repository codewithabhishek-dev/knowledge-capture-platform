import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./popup.css";

type AuthResponse = {
  data?: { connected: boolean; user_id?: string };
  error?: string;
};

function Popup() {
  const [connected, setConnected] = useState(false);
  const [userId, setUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    chrome.runtime.sendMessage({ type: "AUTH_STATUS" }).then((response: AuthResponse) => {
      if (!active) return;
      if (response.error) {
        setError(response.error);
      } else {
        setConnected(response.data?.connected ?? false);
        setUserId(response.data?.user_id ?? "");
      }
      setLoading(false);
    }).catch(() => {
      if (!active) return;
      setError("Could not contact the extension background service.");
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  const connect = async () => {
    setBusy(true);
    setError("");
    try {
      const response = (await chrome.runtime.sendMessage({ type: "AUTH_CONNECT" })) as AuthResponse;
      if (response.error) throw new Error(response.error);
      setConnected(true);
      setUserId(response.data?.user_id ?? "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not connect your account.");
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    setError("");
    try {
      const response = (await chrome.runtime.sendMessage({ type: "AUTH_DISCONNECT" })) as AuthResponse;
      if (response.error) throw new Error(response.error);
      setConnected(false);
      setUserId("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not disconnect this extension.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="popup">
      <h1>Knowledge Capture</h1>
      {loading ? (
        <p role="status">Checking account connection...</p>
      ) : connected ? (
        <>
          <p>Connected to your Knowledge Capture account.</p>
          {userId && <p className="account-id">Account: {userId}</p>}
          <button type="button" onClick={disconnect} disabled={busy}>
            {busy ? "Disconnecting..." : "Disconnect account"}
          </button>
        </>
      ) : (
        <>
          <p>Connect your account to use Knowledge Capture from your browser.</p>
          <button type="button" onClick={connect} disabled={busy}>
            {busy ? "Connecting..." : "Connect account"}
          </button>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </main>
  );
}

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Popup root element is missing");
}

createRoot(rootElement).render(
  <React.StrictMode>
    <Popup />
  </React.StrictMode>,
);
