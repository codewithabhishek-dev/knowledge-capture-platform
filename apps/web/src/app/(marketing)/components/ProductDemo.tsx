"use client";

import { useEffect, useRef, useState } from "react";

const capturedText =
  "A useful idea is easier to revisit when it keeps the context of where it came from.";
const articleTitle = "How good questions make knowledge easier to find";
const workspaces = [
  "AI & Machine Learning",
  "Backend Development",
  "Useful Resources",
];

type DemoView = "article" | "dashboard";

export default function ProductDemo() {
  const [view, setView] = useState<DemoView>("article");
  const [selected, setSelected] = useState(false);
  const [workspace, setWorkspace] = useState(workspaces[0]);
  const [savedWorkspace, setSavedWorkspace] = useState("");
  const [dashboardWorkspace, setDashboardWorkspace] = useState(workspaces[0]);
  const [showAllCaptures, setShowAllCaptures] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const saveTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    },
    []
  );

  const saveCapture = () => {
    if (!selected || saving) return;
    setSaving(true);
    saveTimer.current = window.setTimeout(() => {
      saveTimer.current = null;
      setSavedWorkspace(workspace);
      setDashboardWorkspace(workspace);
      setShowAllCaptures(false);
      setSaved(true);
      setSaving(false);
      setView("dashboard");
    }, 500);
  };

  const replay = () => {
    if (saveTimer.current !== null) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    setView("article");
    setSelected(false);
    setWorkspace(workspaces[0]);
    setSavedWorkspace("");
    setDashboardWorkspace(workspaces[0]);
    setShowAllCaptures(false);
    setSaving(false);
    setSaved(false);
  };

  return (
    <div className="capture-demo" role="region" aria-label="Interactive product preview">
      <div className="capture-demo-chrome">
        <div className="capture-demo-window-controls" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div className="capture-demo-address">
          <span aria-hidden="true">⌑</span>
          fieldnotes.example / good-questions
        </div>
        <span className="capture-demo-preview-label">DEMO</span>
      </div>

      <div className="capture-demo-toolbar">
        <div className="capture-demo-product">
          <span className="capture-demo-mark">K</span>
          <span>Knowledge Capture</span>
        </div>
        <div className="capture-demo-actions">
          <button
            type="button"
            className={view === "article" ? "capture-demo-tab active" : "capture-demo-tab"}
            onClick={() => setView("article")}
          >
            Article
          </button>
          <button
            type="button"
            className={view === "dashboard" ? "capture-demo-tab active" : "capture-demo-tab"}
            onClick={() => saved && setView("dashboard")}
            disabled={!saved}
          >
            Library{saved ? " · 1" : ""}
          </button>
          <button type="button" className="capture-demo-replay" onClick={replay}>
            Reset
          </button>
        </div>
      </div>

      {view === "article" ? (
        <div className="capture-demo-article-layout">
          <article className="capture-demo-article">
            <div className="capture-demo-publication">
              <span className="capture-demo-publication-mark">F</span>
              <span>FIELD NOTES</span>
              <span className="capture-demo-read-time">6 min read</span>
            </div>
            <p className="capture-demo-kicker">LEARNING / PERSONAL KNOWLEDGE</p>
            <h2>{articleTitle}</h2>
            <p className="capture-demo-byline">Maya Chen <span>·</span> 8 min ago</p>
            <p className="capture-demo-copy">
              The most durable notes do more than record information. They keep
              the reason a passage felt worth saving in the first place.
            </p>
            <button
              type="button"
              className={`capture-demo-selection ${selected ? "is-selected" : ""}`}
              onClick={() => setSelected(true)}
              aria-pressed={selected}
              aria-label="Select sample passage to capture"
            >
              {capturedText}
            </button>
            <p className="capture-demo-copy capture-demo-copy-last">
              Keep the idea, keep its source, and bring it back when you need it.
            </p>
            {selected && (
              <div className="capture-demo-popup" role="group" aria-label="Save selected text">
                <div className="capture-demo-popup-header">
                  <span className="capture-demo-mark">K</span>
                  <div>
                    <strong>Save to Knowledge Capture</strong>
                    <small>Selected text · fieldnotes.example</small>
                  </div>
                </div>
                <p className="capture-demo-workspace-label">CHOOSE A WORKSPACE</p>
                <div className="capture-demo-workspaces">
                  {workspaces.map((item) => (
                    <button
                      type="button"
                      key={item}
                      className={workspace === item ? "capture-demo-workspace selected" : "capture-demo-workspace"}
                      onClick={() => setWorkspace(item)}
                      aria-pressed={workspace === item}
                    >
                      <span className="capture-demo-workspace-icon" aria-hidden="true">
                        {item === "AI & Machine Learning" ? "A" : item === "Backend Development" ? "B" : "R"}
                      </span>
                      {item}
                      <span className="capture-demo-workspace-check" aria-hidden="true">
                        {workspace === item ? "✓" : ""}
                      </span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  className="capture-demo-save"
                  onClick={saveCapture}
                  disabled={saving}
                  aria-live="polite"
                >
                  {saving ? (
                    <>
                      <span className="capture-demo-spinner" aria-hidden="true" />
                      Saving capture…
                    </>
                  ) : (
                    <>Save capture <span aria-hidden="true">↗</span></>
                  )}
                </button>
                <p className="capture-demo-local-note">Preview only · nothing is saved to an account</p>
              </div>
            )}
          </article>
          <aside className="capture-demo-side-note" aria-hidden="true">
            <span>TRY IT</span>
            <p>Click the passage to start a capture.</p>
            <div className="capture-demo-side-rule" />
            <p className="capture-demo-side-source">Source stays attached<br />to every capture.</p>
          </aside>
        </div>
      ) : (
        <section className="capture-demo-library" aria-label="Demo knowledge dashboard">
          <aside className="capture-demo-sidebar">
            <p className="capture-demo-sidebar-label">YOUR LIBRARY</p>
            <button
              type="button"
              className={`capture-demo-all-captures ${showAllCaptures ? "active" : ""}`}
              onClick={() => setShowAllCaptures(true)}
            >
              <span aria-hidden="true">▤</span>
              All captures
              <small>{saved ? "1" : "0"}</small>
            </button>
            <p className="capture-demo-sidebar-label capture-demo-workspaces-label">WORKSPACES</p>
            {workspaces.map((item) => (
              <button
                type="button"
                key={item}
                className={`capture-demo-sidebar-workspace ${!showAllCaptures && dashboardWorkspace === item ? "active" : ""}`}
                onClick={() => {
                  setDashboardWorkspace(item);
                  setShowAllCaptures(false);
                }}
              >
                <span aria-hidden="true">◫</span>
                {item}
                {saved && savedWorkspace === item && <small>1</small>}
              </button>
            ))}
          </aside>
          <div className="capture-demo-library-main">
            <div className="capture-demo-library-heading">
              <div>
                <p>DEMO WORKSPACE</p>
                <h2>{showAllCaptures ? "All captures" : dashboardWorkspace}</h2>
              </div>
              <span className="capture-demo-count">
                {saved && (showAllCaptures || dashboardWorkspace === savedWorkspace)
                  ? "1 capture"
                  : "No captures"}
              </span>
            </div>
            {saved && (showAllCaptures || dashboardWorkspace === savedWorkspace) ? (
              <article className="capture-demo-capture-card">
                <div className="capture-demo-capture-topline">
                  <span className="capture-demo-capture-kind">SELECTED TEXT</span>
                  <span className="capture-demo-saved-badge"><span /> Saved</span>
                </div>
                <blockquote>“{capturedText}”</blockquote>
                <div className="capture-demo-capture-source">
                  <span className="capture-demo-source-icon">F</span>
                  <div>
                    <strong>{articleTitle}</strong>
                    <small>fieldnotes.example</small>
                  </div>
                  <span className="capture-demo-source-link" aria-hidden="true">↗</span>
                </div>
              </article>
            ) : (
              <div className="capture-demo-empty">
                <span aria-hidden="true">⌕</span>
                <p>No captures in this workspace yet.</p>
                <button type="button" onClick={() => setView("article")}>
                  Back to the article
                </button>
              </div>
            )}
            {saved && (
              <div className="capture-demo-toast" role="status">
                <span aria-hidden="true">✓</span> Capture saved to {savedWorkspace}
              </div>
            )}
          </div>
        </section>
      )}
      <div className="capture-demo-footnote">
        <span><span className="capture-demo-status-dot" /> SIMULATED PREVIEW</span>
        <span>Local demo data only</span>
      </div>
    </div>
  );
}
