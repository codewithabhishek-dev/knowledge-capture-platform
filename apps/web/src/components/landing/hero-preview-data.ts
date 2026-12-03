export type CaptureStatus = "unread" | "reading" | "reviewed";
export type CapturePriority = "Low" | "Medium" | "High";

export type PreviewCapture = {
  id: string;
  title: string;
  excerpt: string;
  source: string;
  workspace: string;
  priority: CapturePriority;
  tags: string[];
  savedAt: string;
  unread: boolean;
  status: CaptureStatus;
  activity: { who: string; what: string; when: string }[];
};

// Order matters: the status pill cycles through this list.
export const STATUS_ORDER: CaptureStatus[] = ["unread", "reading", "reviewed"];

export const STATUS_LABEL: Record<CaptureStatus, string> = {
  unread: "Unread",
  reading: "Reading",
  reviewed: "Reviewed",
};

export const WORKSPACES = ["Research", "Product", "Engineering notes"] as const;

export const PREVIEW_CAPTURES: PreviewCapture[] = [
  {
    id: "CAP-142",
    title: "Keep the source next to the idea",
    excerpt:
      "A useful idea is easier to revisit when it keeps the context it came from: the page, the author, and the sentence around it.",
    source: "fieldnotes.example",
    workspace: "Research",
    priority: "High",
    tags: ["context", "notes"],
    savedAt: "2m",
    unread: true,
    status: "unread",
    activity: [
      { who: "You", what: "captured this passage", when: "2m" },
      { who: "Extension", what: "attached the source link", when: "2m" },
    ],
  },
  {
    id: "CAP-139",
    title: "Idempotency keys for retried requests",
    excerpt:
      "Store a client-generated key with each write so a retried request returns the original result instead of creating a duplicate.",
    source: "apidesign.example",
    workspace: "Engineering notes",
    priority: "Medium",
    tags: ["api", "reliability"],
    savedAt: "1h",
    unread: true,
    status: "reading",
    activity: [
      { who: "You", what: "moved to Engineering notes", when: "40m" },
      { who: "You", what: "captured this passage", when: "1h" },
    ],
  },
  {
    id: "CAP-131",
    title: "Retrieval beats a bigger prompt",
    excerpt:
      "Searching a small, well-organized library of notes often answers a question better than pasting everything into one long prompt.",
    source: "mlweekly.example",
    workspace: "Research",
    priority: "Medium",
    tags: ["search", "ai"],
    savedAt: "3h",
    unread: false,
    status: "reviewed",
    activity: [
      { who: "You", what: "marked as reviewed", when: "2h" },
      { who: "You", what: "captured this passage", when: "3h" },
    ],
  },
  {
    id: "CAP-127",
    title: "Onboarding should show the empty state first",
    excerpt:
      "New users learn the product faster when the first screen shows what a finished workspace looks like, then lets them fill it in.",
    source: "productcraft.example",
    workspace: "Product",
    priority: "Low",
    tags: ["onboarding"],
    savedAt: "Yesterday",
    unread: false,
    status: "reading",
    activity: [{ who: "You", what: "captured this passage", when: "1d" }],
  },
  {
    id: "CAP-118",
    title: "Row-level security as a second lock",
    excerpt:
      "Database policies are a safety net, not a replacement for checking ownership in the service that runs the query.",
    source: "dbsecurity.example",
    workspace: "Engineering notes",
    priority: "High",
    tags: ["security", "database"],
    savedAt: "2d",
    unread: false,
    status: "reviewed",
    activity: [
      { who: "You", what: "marked as reviewed", when: "1d" },
      { who: "You", what: "captured this passage", when: "2d" },
    ],
  },
  {
    id: "CAP-104",
    title: "Small teams write things down",
    excerpt:
      "Short written notes replace many meetings: a decision, the reason for it, and a link to where the idea started.",
    source: "teamnotes.example",
    workspace: "Product",
    priority: "Low",
    tags: ["writing", "teams"],
    savedAt: "4d",
    unread: false,
    status: "unread",
    activity: [{ who: "You", what: "captured this passage", when: "4d" }],
  },
];
