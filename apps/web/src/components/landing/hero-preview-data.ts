export type CaptureStatus = "unread" | "reading" | "review" | "reviewed";
export type CapturePriority = "Urgent" | "High" | "Medium" | "Low";

export const WORKSPACES = ["Research", "Product", "Engineering notes"] as const;
export type Workspace = (typeof WORKSPACES)[number];

export type Member = { name: string; initials: string; className: string };
export type ChecklistItem = { id: string; text: string; done: boolean };
export type ActivityEntry = {
  id: string;
  who: string;
  kind: "event" | "comment";
  text: string;
  when: string;
};

export type PreviewCapture = {
  id: string;
  title: string;
  excerpt: string;
  source: string;
  workspace: Workspace;
  priority: CapturePriority;
  status: CaptureStatus;
  assignee: string;
  labels: string[];
  starred: boolean;
  unread: boolean;
  savedAt: string;
  checklist: ChecklistItem[];
  activity: ActivityEntry[]; // newest first
};

// Order matters: the property pills cycle through these lists.
export const STATUS_ORDER: CaptureStatus[] = ["unread", "reading", "review", "reviewed"];
export const STATUS_LABEL: Record<CaptureStatus, string> = {
  unread: "Unread",
  reading: "Reading",
  review: "In review",
  reviewed: "Reviewed",
};
export const PRIORITY_ORDER: CapturePriority[] = ["Urgent", "High", "Medium", "Low"];

export const MEMBERS: Member[] = [
  { name: "You", initials: "Y", className: "bg-primary text-primary-foreground" },
  { name: "Maya", initials: "M", className: "bg-[#4a4a9c] text-white" },
  { name: "Dev", initials: "D", className: "bg-[#2f6f62] text-white" },
  { name: "Sam", initials: "S", className: "bg-[#8a5a2b] text-white" },
];
export const LABELS = ["Idea", "Reference", "Security", "API"];

/** The item that follows `current` in `order`, wrapping around. */
export function cycle<T>(order: readonly T[], current: T): T {
  return order[(order.indexOf(current) + 1) % order.length];
}

export const NAV_VIEWS = [
  { key: "library", label: "Library" },
  { key: "unread", label: "Unread" },
  { key: "mine", label: "Assigned to me" },
  { key: "review", label: "In review" },
  { key: "starred", label: "Starred" },
] as const;
export type NavKey = (typeof NAV_VIEWS)[number]["key"];
export type ViewKey = NavKey | Workspace;

export function viewLabel(view: ViewKey): string {
  return NAV_VIEWS.find((item) => item.key === view)?.label ?? view;
}

// One rule set for the list, the sidebar counts and keyboard navigation.
export function matchesView(capture: PreviewCapture, view: ViewKey): boolean {
  switch (view) {
    case "library":
      return true;
    case "unread":
      return capture.status === "unread";
    case "mine":
      return capture.assignee === "You";
    case "review":
      return capture.status === "review";
    case "starred":
      return capture.starred;
    default:
      return capture.workspace === view;
  }
}

export const FILTERS = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "priority", label: "Priority" },
] as const;
export type FilterKey = (typeof FILTERS)[number]["key"];

export function matchesFilter(capture: PreviewCapture, filter: FilterKey): boolean {
  if (filter === "active") return capture.status !== "reviewed";
  if (filter === "priority") return capture.priority === "Urgent" || capture.priority === "High";
  return true;
}

export const PREVIEW_CAPTURES: PreviewCapture[] = [
  {
    id: "CAP-142",
    title: "Keep the source next to the idea",
    excerpt:
      "A useful idea is easier to revisit when it keeps the context it came from: the page, the author, and the sentence around it.",
    source: "fieldnotes.example",
    workspace: "Research",
    priority: "High",
    status: "reading",
    assignee: "You",
    labels: ["Idea", "Reference"],
    starred: true,
    unread: false,
    savedAt: "2m",
    checklist: [
      { id: "a", text: "Highlight the key sentence", done: true },
      { id: "b", text: "Add the author as a tag", done: false },
      { id: "c", text: "Link to related notes", done: false },
    ],
    activity: [
      { id: "a1", who: "Extension", kind: "event", text: "attached the source link", when: "2m" },
      { id: "a2", who: "You", kind: "event", text: "captured this passage", when: "2m" },
    ],
  },
  {
    id: "CAP-139",
    title: "Idempotency keys for retried requests",
    excerpt:
      "Store a client-generated key with each write so a retried request returns the original result instead of creating a duplicate.",
    source: "apidesign.example",
    workspace: "Engineering notes",
    priority: "Urgent",
    status: "reading",
    assignee: "Dev",
    labels: ["API"],
    starred: false,
    unread: true,
    savedAt: "1h",
    checklist: [
      { id: "a", text: "Note the key format", done: true },
      { id: "b", text: "Compare with our capture endpoint", done: false },
    ],
    activity: [
      { id: "b1", who: "Dev", kind: "comment", text: "Same idea as client_capture_id. Worth a closer read.", when: "40m" },
      { id: "b2", who: "You", kind: "event", text: "captured this passage", when: "1h" },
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
    status: "review",
    assignee: "Maya",
    labels: ["Idea"],
    starred: false,
    unread: true,
    savedAt: "3h",
    checklist: [
      { id: "a", text: "Summarize in one line", done: true },
      { id: "b", text: "Find a second source", done: true },
      { id: "c", text: "Share with the team", done: false },
    ],
    activity: [
      { id: "c1", who: "Maya", kind: "event", text: "moved to review", when: "2h" },
      { id: "c2", who: "You", kind: "event", text: "captured this passage", when: "3h" },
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
    status: "unread",
    assignee: "Sam",
    labels: ["Reference"],
    starred: false,
    unread: true,
    savedAt: "1d",
    checklist: [
      { id: "a", text: "Screenshot the example", done: false },
      { id: "b", text: "Add to onboarding notes", done: false },
    ],
    activity: [{ id: "d1", who: "You", kind: "event", text: "captured this passage", when: "1d" }],
  },
  {
    id: "CAP-118",
    title: "Row-level security as a second lock",
    excerpt:
      "Database policies are a safety net, not a replacement for checking ownership in the service that runs the query.",
    source: "dbsecurity.example",
    workspace: "Engineering notes",
    priority: "High",
    status: "reviewed",
    assignee: "You",
    labels: ["Security"],
    starred: true,
    unread: false,
    savedAt: "2d",
    checklist: [
      { id: "a", text: "Read the policy examples", done: true },
      { id: "b", text: "Check ownership filters in queries", done: true },
    ],
    activity: [
      { id: "e1", who: "You", kind: "event", text: "marked as reviewed", when: "1d" },
      { id: "e2", who: "You", kind: "event", text: "captured this passage", when: "2d" },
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
    status: "unread",
    assignee: "Maya",
    labels: ["Idea"],
    starred: false,
    unread: false,
    savedAt: "4d",
    checklist: [
      { id: "a", text: "Draft a decision template", done: false },
      { id: "b", text: "Try it on the next decision", done: false },
    ],
    activity: [{ id: "f1", who: "You", kind: "event", text: "captured this passage", when: "4d" }],
  },
];
