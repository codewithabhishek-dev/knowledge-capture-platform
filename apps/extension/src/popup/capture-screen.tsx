import { useEffect, useRef, useState } from "react";
import type { Capture, Tag, Workspace } from "@knowledge-capture/shared";
import { hasMarkdownStructure, structureContent } from "@knowledge-capture/shared";
import { pickDefaultWorkspace } from "./capture-input";
import { discardPendingCapture, readPendingCapture } from "../background/pending-capture";
import { readActivePage, type PageReadResult } from "./page-info";
import { createSingleFlight } from "./single-flight";
import { saveCapture } from "./save-capture";
import { TagSelect } from "./tag-select";
import { worker, WorkerError } from "./worker";
import { CheckIcon } from "./icons";
import { Favicon } from "./favicon";

type Organization =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; workspaces: Workspace[]; tags: Tag[] };

type Outcome =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "error"; message: string }
  // The capture is saved; only its tags failed. Retrying never creates a second capture.
  | { kind: "tags_failed"; capture: Capture; message: string }
  | { kind: "saved"; capture: Capture };

interface CaptureScreenProps {
  /** Set when the right-click menu opened this screen: the selection comes from it, not the active tab. */
  pendingId?: string;
  /** Called when the API says the session is gone, so the app can show the sign-in screen. */
  onSignedOut: () => void;
}

export function CaptureScreen({ pendingId, onSignedOut }: CaptureScreenProps) {
  const [page, setPage] = useState<PageReadResult | null>(null);
  const [org, setOrg] = useState<Organization>({ state: "loading" });
  const [title, setTitle] = useState("");
  // The text to save: starts as the selection and may be edited before saving.
  const [text, setText] = useState("");
  const [contentFormat, setContentFormat] = useState<"text" | "markdown">("text");
  const [workspaceId, setWorkspaceId] = useState("");
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [outcome, setOutcome] = useState<Outcome>({ kind: "idle" });
  // One key per capture attempt: a repeated create returns the original instead of a duplicate.
  const clientCaptureId = useRef(crypto.randomUUID());
  const singleFlight = useRef(createSingleFlight()).current;

  async function readPage() {
    setPage(null);
    const result = pendingId ? await readPendingPage(pendingId) : await readActivePage();
    setPage(result);
    if (result.kind === "ok") {
      setTitle((current) => current || result.page.title);
      const structured = structureContent(result.page.selection, {
        html: result.page.selectionHtml,
        baseUrl: result.page.url,
      });
      setText(structured);
      setContentFormat(hasMarkdownStructure(structured) ? "markdown" : "text");
    }
  }

  async function loadOrganization() {
    setOrg({ state: "loading" });
    try {
      const { workspaces, tags } = await worker.loadOrganization();
      // The default workspace, as the website does, unless the user picks another.
      setWorkspaceId((current) => current || pickDefaultWorkspace(workspaces)?.id || "");
      setOrg({ state: "ready", workspaces, tags });
    } catch (error) {
      if (error instanceof WorkerError && error.status === 401) return onSignedOut();
      setOrg({ state: "error", message: (error as Error).message });
    }
  }

  useEffect(() => {
    void readPage();
    void loadOrganization();
    // Runs once when the popup opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function save() {
    // Ignores a second click that arrives before the first save has finished.
    return singleFlight(async () => {
      if (page?.kind !== "ok") return;
      const created = outcome.kind === "tags_failed" ? outcome.capture : undefined;
      setOutcome({ kind: "saving" });
      const result = await saveCapture(worker, {
        page: page.page,
        draft: { title, workspaceId, content: text.trim(), contentFormat },
        tagIds,
        clientCaptureId: clientCaptureId.current,
        created,
      });
      if (result.status === "saved") {
        if (pendingId) void discardPendingCapture(pendingId);
        return setOutcome({ kind: "saved", capture: result.capture });
      }
      if (result.status === "invalid") return setOutcome({ kind: "error", message: result.message });
      if (result.error.status === 401) return onSignedOut();
      if (result.status === "tags_failed") {
        return setOutcome({ kind: "tags_failed", capture: result.capture, message: result.error.message });
      }
      setOutcome({ kind: "error", message: result.error.message });
    });
  }

  function cancel() {
    if (pendingId) void discardPendingCapture(pendingId);
    window.close(); // closes the popup, or the capture window opened by the right-click menu
  }

  function captureAnother() {
    clientCaptureId.current = crypto.randomUUID();
    setTagIds([]);
    setOutcome({ kind: "idle" });
    setTitle("");
    void readPage();
  }

  if (outcome.kind === "saved") {
    return (
      <section className="stack" aria-live="polite">
        <p className="success" role="status">
          <CheckIcon /> Saved to your library
        </p>
        <p className="hint">&ldquo;{outcome.capture.title}&rdquo; is now in All Captures on the website.</p>
        {pendingId ? (
          <button type="button" className="button button-outline" onClick={cancel}>
            Close
          </button>
        ) : (
          <button type="button" className="button button-outline" onClick={captureAnother}>
            Capture another selection
          </button>
        )}
      </section>
    );
  }

  const saving = outcome.kind === "saving";
  const tagsFailed = outcome.kind === "tags_failed";
  const hasSelection = page?.kind === "ok" && page.page.selection.length > 0;
  // Without a usable selection there is nothing to save, so only the explanation is shown.
  if (!hasSelection) return <SourcePreview page={page} onRetry={() => void readPage()} />;
  const canSave = hasSelection && org.state === "ready" && !saving && title.trim() !== "" && text.trim() !== "";

  return (
    <form
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <SourcePreview page={page} onRetry={() => void readPage()} />

      <div className="field-group">
        <label htmlFor="capture-text">Structured preview</label>
        <p className="hint">Review and edit the formatted selection before saving.</p>
        <textarea
          id="capture-text"
          className="field field-text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={5}
          disabled={saving || tagsFailed}
        />
        {page?.kind === "ok" && page.page.selection !== text && (
          <button
            type="button"
            className="button button-outline button-xs"
            onClick={() => {
              setText(page.page.selection);
              setContentFormat("text");
            }}
            disabled={saving || tagsFailed}
          >
            Restore original selection
          </button>
        )}
      </div>

      <div className="field-group">
        <label htmlFor="capture-title">Title</label>
        <input
          id="capture-title"
          className="field"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          disabled={saving || tagsFailed}
          autoComplete="off"
        />
      </div>

      {org.state === "loading" && <p className="hint" role="status">Loading your workspaces and tags...</p>}
      {org.state === "error" && (
        <div role="alert" className="notice notice-error">
          <span>{org.message}</span>
          <button type="button" className="button button-outline button-xs" onClick={() => void loadOrganization()}>
            Try again
          </button>
        </div>
      )}
      {org.state === "ready" && (
        <>
          <div className="field-group">
            <label htmlFor="capture-workspace">Workspace</label>
            {org.workspaces.length === 0 ? (
              <p className="hint">No workspaces yet. Create one on the website first.</p>
            ) : (
              <select
                id="capture-workspace"
                className="field"
                value={workspaceId}
                onChange={(event) => setWorkspaceId(event.target.value)}
                disabled={saving || tagsFailed}
              >
                {org.workspaces.map((workspace) => (
                  <option key={workspace.id} value={workspace.id}>
                    {workspace.name}
                    {workspace.is_default ? " (default)" : ""}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="field-group">
            <span className="label">Tags</span>
            <TagSelect tags={org.tags} selectedIds={tagIds} onChange={setTagIds} disabled={saving} />
          </div>
        </>
      )}

      {outcome.kind === "error" && (
        <p className="notice notice-error" role="alert">
          {outcome.message}
        </p>
      )}
      {tagsFailed && (
        <p className="notice notice-error" role="alert">
          The capture was saved, but its tags could not be saved: {outcome.message}
        </p>
      )}

      <div className="actions">
        <button type="submit" className="button button-primary" disabled={tagsFailed ? saving : !canSave}>
          {saving ? "Saving..." : tagsFailed ? "Retry saving tags" : "Save Capture"}
        </button>
        <button type="button" className="button button-outline" onClick={cancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function SourcePreview({ page, onRetry }: { page: PageReadResult | null; onRetry: () => void }) {
  if (!page) return <p className="hint" role="status">Reading the page...</p>;
  if (page.kind !== "ok") {
    return (
      <div className="notice" role="alert">
        <span>{page.message}</span>
        {page.kind === "failed" && (
          <button type="button" className="button button-outline button-xs" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    );
  }
  const { selection, title, url, faviconUrl } = page.page;
  return (
    <section className="source glass" aria-label="Source page">
      <div className="source-head">
        <Favicon src={faviconUrl} />
        <div className="source-text">
          <p className="source-title truncate" title={title}>{title}</p>
          <p className="source-url truncate" title={url}>{url}</p>
        </div>
      </div>
      {selection ? null : (
        <div className="empty">
          <p>No text is selected on this page.</p>
          <p className="hint">Select the text you want to keep, then check again. The popup does not capture the whole page.</p>
          <button type="button" className="button button-outline button-xs" onClick={onRetry}>
            Read selection again
          </button>
        </div>
      )}
    </section>
  );
}

async function readPendingPage(id: string): Promise<PageReadResult> {
  const page = await readPendingCapture(id);
  return page
    ? { kind: "ok", page }
    : { kind: "failed", message: "This capture is no longer available. Select the text again and use the right-click menu." };
}
