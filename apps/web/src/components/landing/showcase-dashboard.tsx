import { Folder } from "lucide-react";
import {
  TAGS,
  WORKSPACES,
  formatShortDate,
  sourceDomain,
  type PreviewCapture,
} from "@/components/landing/hero-preview-data";

type ShowcaseDashboardProps = {
  captures: PreviewCapture[];
  onOpenCapture: (id: string) => void;
  onOpenWorkspace: (id: string) => void;
};

export function ShowcaseDashboard({ captures, onOpenCapture, onOpenWorkspace }: ShowcaseDashboardProps) {
  const recent = [...captures].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);
  const stats = [
    ["Captures", captures.length],
    ["Workspaces", WORKSPACES.length],
    ["Tags", TAGS.length],
  ] as const;

  return (
    <section aria-label="Dashboard" className="flex min-w-0 flex-1 flex-col gap-4 bg-[#141519] p-4">
      <h3 className="text-base font-semibold tracking-[-0.02em]">Dashboard</h3>
      <dl className="grid grid-cols-3 gap-2">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-md border border-white/[0.08] bg-[#191b20] px-3 py-2">
            <dt className="text-[11px] text-subtle">{label}</dt>
            <dd className="text-lg font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <div>
        <h4 className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-subtle">Recent captures</h4>
        {recent.length === 0 ? (
          <p className="text-xs text-muted-foreground">Nothing saved yet.</p>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {recent.map((capture) => (
              <li key={capture.id}>
                <button
                  type="button"
                  onClick={() => onOpenCapture(capture.id)}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors hover:bg-[#191b20]"
                >
                  <span className="min-w-0 flex-1 truncate">{capture.title}</span>
                  <span className="shrink-0 text-[11px] text-subtle max-sm:hidden">
                    {sourceDomain(capture.sourceUrl) ?? "Note"}
                  </span>
                  <span className="shrink-0 text-[11px] tabular-nums text-subtle">
                    {formatShortDate(capture.createdAt)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h4 className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-subtle">Workspaces</h4>
        <ul className="flex flex-wrap gap-1.5">
          {WORKSPACES.map((workspace) => (
            <li key={workspace.id}>
              <button
                type="button"
                onClick={() => onOpenWorkspace(workspace.id)}
                className="flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#191b20] px-2 py-1 text-xs transition-colors hover:border-white/20 hover:bg-[#1e2028]"
              >
                <Folder size={12} aria-hidden="true" />
                {workspace.name}
                <span className="tabular-nums text-subtle">
                  {captures.filter((c) => c.workspaceId === workspace.id).length}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
