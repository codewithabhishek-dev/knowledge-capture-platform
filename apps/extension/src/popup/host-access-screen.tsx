interface HostAccessScreenProps {
  busy: boolean;
  onGrant: () => void;
}

export function HostAccessScreen({ busy, onGrant }: HostAccessScreenProps) {
  return (
    <section className="stack">
      <div>
        <h2>Allow access to Knowledge Capture</h2>
        <p className="hint">
          Your browser has not given this extension access to the Knowledge Capture server yet. It is
          only used to sign you in and save your captures.
        </p>
      </div>
      <button type="button" className="button button-primary" onClick={onGrant} disabled={busy}>
        {busy ? "Waiting for permission..." : "Allow access"}
      </button>
    </section>
  );
}
