import {
  AUTH_MODES,
  type AuthMode,
  type FieldName,
} from "@/features/auth/auth-config";

export type FormValues = Record<FieldName, string>;
export type FieldErrors = Partial<Record<FieldName, string>>;

export const EMPTY_VALUES: FormValues = { fullName: "", email: "", password: "", workspaceName: "" };

// Matches Supabase's own minimum plus a margin; strength below is advisory only.
export const MIN_PASSWORD_LENGTH = 8;
const MAX_NAME_LENGTH = 80;
const MAX_WORKSPACE_NAME_LENGTH = 60;
// Deliberately loose: the server is the real check, this only catches typos.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

type Validator = (value: string, mode: AuthMode) => string | undefined;

const VALIDATORS: Record<FieldName, Validator> = {
  fullName: (value) => {
    const name = value.trim();
    if (!name) return "Enter your full name.";
    if (name.length < 2) return "Your name should be at least 2 characters.";
    if (name.length > MAX_NAME_LENGTH) return `Keep your name under ${MAX_NAME_LENGTH} characters.`;
    return undefined;
  },
  email: (value) => {
    const email = value.trim();
    if (!email) return "Enter your email address.";
    if (!EMAIL_PATTERN.test(email)) return "Enter a valid email address, like you@example.com.";
    return undefined;
  },
  // Optional: only the length is checked.
  workspaceName: (value) =>
    value.trim().length > MAX_WORKSPACE_NAME_LENGTH
      ? `Keep the workspace name under ${MAX_WORKSPACE_NAME_LENGTH} characters.`
      : undefined,
  password: (value, mode) => {
    if (!value) return "Enter your password.";
    // Existing accounts may predate today's rules, so sign-in only requires a value.
    if (mode === "signup" && value.length < MIN_PASSWORD_LENGTH) {
      return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
    }
    return undefined;
  },
};

export function validateField(mode: AuthMode, name: FieldName, value: string): string | undefined {
  return VALIDATORS[name](value, mode);
}

/** Validates only the fields the mode renders, so hidden sign-up fields never block sign-in. */
export function validateForm(mode: AuthMode, values: FormValues): FieldErrors {
  const errors: FieldErrors = {};
  for (const name of AUTH_MODES[mode].fields) {
    const message = validateField(mode, name, values[name]);
    if (message) errors[name] = message;
  }
  return errors;
}

export interface PasswordStrength {
  /** 0 (empty) to 4, used for the meter segments. */
  score: 0 | 1 | 2 | 3 | 4;
  label: "Too short" | "Weak" | "Fair" | "Good" | "Strong";
}

export function getPasswordStrength(password: string): PasswordStrength {
  if (!password) return { score: 0, label: "Too short" };
  if (password.length < MIN_PASSWORD_LENGTH) return { score: 1, label: "Too short" };

  const checks = [
    password.length >= 12,
    /[a-z]/.test(password) && /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ];
  const passed = checks.filter(Boolean).length;
  if (passed <= 1) return { score: 1, label: "Weak" };
  if (passed === 2) return { score: 2, label: "Fair" };
  if (passed === 3) return { score: 3, label: "Good" };
  return { score: 4, label: "Strong" };
}
