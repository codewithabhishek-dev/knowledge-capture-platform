interface ConnectScreenProps {
  busy: boolean;
  onConnect: () => void;
}

export function ConnectScreen({ busy, onConnect }: ConnectScreenProps) {
  return (
    <section className="stack">
      <div>
        <h2>Connect your account</h2>
        <p className="hint">
          Sign in on the Knowledge Capture website to approve this extension. Your captures are saved to
          the same library you see there.
        </p>
      </div>
      <button type="button" className="button button-primary" onClick={onConnect} disabled={busy}>
        {busy ? "Waiting for sign-in..." : "Connect to Knowledge Capture"}
      </button>
    </section>
  );
}
