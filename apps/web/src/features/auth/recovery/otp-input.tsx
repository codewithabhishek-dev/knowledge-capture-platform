"use client";

import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { Input } from "@/components/ui/input";
import { RECOVERY_CODE_LENGTH } from "@/features/auth/recovery/recovery-actions";

interface OtpInputProps {
  /** Digits entered so far (0 to RECOVERY_CODE_LENGTH characters). */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  /** Id of the element that describes the group (for example an error message). */
  describedBy?: string;
}

const digitsOnly = (text: string) => text.replace(/\D/g, "");

/** One box per digit: typing advances, Backspace and the arrow keys move back, pasting fills every box. */
export function OtpInput({ value, onChange, disabled, invalid, describedBy }: OtpInputProps) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);

  function focusBox(index: number) {
    refs.current[Math.max(0, Math.min(RECOVERY_CODE_LENGTH - 1, index))]?.focus();
  }

  /** Writes `digits` starting at `index` and moves focus after the last digit written. */
  function insert(index: number, digits: string) {
    if (!digits) return;
    const next = (value.slice(0, index) + digits + value.slice(index + digits.length)).slice(0, RECOVERY_CODE_LENGTH);
    onChange(next);
    focusBox(index + digits.length);
  }

  function handleChange(index: number, text: string) {
    const digits = digitsOnly(text);
    if (digits) insert(index, digits);
    else onChange(value.slice(0, index) + value.slice(index + 1));
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace" && !value[index]) {
      event.preventDefault();
      onChange(value.slice(0, Math.max(0, index - 1)) + value.slice(index));
      focusBox(index - 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusBox(index - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      focusBox(index + 1);
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    const digits = digitsOnly(event.clipboardData.getData("text")).slice(0, RECOVERY_CODE_LENGTH);
    if (!digits) return;
    onChange(digits);
    focusBox(digits.length);
  }

  return (
    <div role="group" aria-label="Verification code" className="flex justify-between gap-2">
      {Array.from({ length: RECOVERY_CODE_LENGTH }, (_, index) => (
        <Input
          key={index}
          ref={(element: HTMLInputElement | null) => {
            refs.current[index] = element;
          }}
          value={value[index] ?? ""}
          onChange={(event) => handleChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={handlePaste}
          onFocus={(event) => event.target.select()}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={index === 0 ? "one-time-code" : "off"}
          aria-label={`Digit ${index + 1} of ${RECOVERY_CODE_LENGTH}`}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          disabled={disabled}
          className="h-12 min-w-0 flex-1 px-0 text-center text-lg font-semibold"
        />
      ))}
    </div>
  );
}
