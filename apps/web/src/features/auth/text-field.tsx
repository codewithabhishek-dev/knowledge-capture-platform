import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id"> {
  id: string;
  label: string;
  error?: string;
  /** Extra element inside the input's right edge, e.g. the password visibility toggle. */
  trailing?: ReactNode;
  /** Id of an extra element (e.g. the strength meter) that also describes the input. */
  describedBy?: string;
}

export function TextField({ id, label, error, trailing, describedBy, className, ...inputProps }: TextFieldProps) {
  const errorId = `${id}-error`;
  const descriptions = [error ? errorId : null, describedBy].filter(Boolean).join(" ");

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-foreground">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={descriptions || undefined}
          className={cn(
            "h-11 w-full rounded-md border border-glass-border bg-glass-field px-3.5 text-sm text-foreground backdrop-blur-sm placeholder:text-subtle",
            "transition-[border-color,box-shadow,background-color] hover:border-line-strong focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-accent/40",
            "aria-invalid:border-destructive",
            trailing && "pr-11",
            className,
          )}
          {...inputProps}
        />
        {trailing && <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>}
      </div>
      {error && (
        <p id={errorId} className="mt-1.5 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
