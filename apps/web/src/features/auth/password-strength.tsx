import { cn } from "@/lib/utils";
import { getPasswordStrength } from "@/features/auth/validation";

const SEGMENT_COLORS = ["bg-rose-400", "bg-amber-400", "bg-sky-400", "bg-emerald-400"] as const;

export function PasswordStrength({ id, password }: { id: string; password: string }) {
  const { score, label } = getPasswordStrength(password);

  return (
    <div id={id} className="mt-2" aria-live="polite">
      <div className="flex gap-1.5" aria-hidden>
        {SEGMENT_COLORS.map((color, index) => (
          <span
            key={color}
            className={cn(
              "h-1 flex-1 rounded-full bg-line-strong transition-colors duration-300",
              index < score && color,
            )}
          />
        ))}
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">
        {password ? `Password strength: ${label}` : "Use 8 or more characters with a mix of types."}
      </p>
    </div>
  );
}
