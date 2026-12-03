import {
  CheckCircle2,
  Circle,
  CircleDot,
  CircleDotDashed,
  SignalHigh,
  SignalLow,
  SignalMedium,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { MEMBERS, type CapturePriority, type CaptureStatus } from "@/components/landing/hero-preview-data";

const STATUS_ICON: Record<CaptureStatus, { icon: LucideIcon; className: string }> = {
  unread: { icon: Circle, className: "text-subtle" },
  reading: { icon: CircleDot, className: "text-amber-300/90" },
  review: { icon: CircleDotDashed, className: "text-[#9d9cf0]" },
  reviewed: { icon: CheckCircle2, className: "text-primary" },
};

const PRIORITY_ICON: Record<CapturePriority, { icon: LucideIcon; className: string }> = {
  Urgent: { icon: TriangleAlert, className: "text-orange-400" },
  High: { icon: SignalHigh, className: "text-foreground" },
  Medium: { icon: SignalMedium, className: "text-muted-foreground" },
  Low: { icon: SignalLow, className: "text-subtle" },
};

export function StatusIcon({ status, size = 14 }: { status: CaptureStatus; size?: number }) {
  const { icon: Icon, className } = STATUS_ICON[status];
  return <Icon size={size} className={className} aria-hidden="true" />;
}

export function PriorityIcon({ priority, size = 13 }: { priority: CapturePriority; size?: number }) {
  const { icon: Icon, className } = PRIORITY_ICON[priority];
  return <Icon size={size} className={className} aria-hidden="true" />;
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  const member = MEMBERS.find((m) => m.name === name);
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-4 shrink-0 place-items-center rounded-full text-[9px] font-semibold",
        member?.className ?? "bg-[#20242b] text-foreground",
        className,
      )}
    >
      {member?.initials ?? name[0]}
    </span>
  );
}
