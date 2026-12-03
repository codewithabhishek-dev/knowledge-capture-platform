export type AuthMode = "signin" | "signup";
export type FieldName = "fullName" | "email" | "password" | "workspaceName";

export interface FieldDefinition {
  label: string;
  type: "text" | "email" | "password";
  placeholder?: string;
  autoComplete: string;
}

export const FIELD_DEFINITIONS: Record<FieldName, FieldDefinition> = {
  fullName: { label: "Full name", type: "text", placeholder: "Ada Lovelace", autoComplete: "name" },
  email: { label: "Email", type: "email", placeholder: "you@example.com", autoComplete: "email" },
  password: { label: "Password", type: "password", placeholder: "At least 8 characters", autoComplete: "off" },
  workspaceName: { label: "Workspace name (optional)", type: "text", placeholder: "e.g. Research notes", autoComplete: "organization" },
};

export interface AuthModeConfig {
  /** Tab label in the mode switch. */
  tabLabel: string;
  heading: string;
  subcopy: string;
  /** Headline and line shown above the preview poster. */
  posterTitle: string;
  posterCopy: string;
  submitLabel: string;
  submittingLabel: string;
  /** Fields rendered, in order. Everything else about a field lives in FIELD_DEFINITIONS. */
  fields: FieldName[];
  passwordAutoComplete: "current-password" | "new-password";
  showPasswordStrength: boolean;
  showRememberMe: boolean;
  showForgotPassword: boolean;
  /** Prompt under the form that switches to the other mode. */
  switchPrompt: string;
  switchLabel: string;
  /** Route the address bar shows for this mode (the existing public URLs). */
  path: string;
}

export const AUTH_MODE_ORDER: AuthMode[] = ["signin", "signup"];

export const AUTH_MODES: Record<AuthMode, AuthModeConfig> = {
  signin: {
    tabLabel: "Sign in",
    heading: "Welcome back",
    subcopy: "Sign in to pick up your saved captures where you left off.",
    posterTitle: "Pick up where you left off.",
    posterCopy: "Your saved passages, their sources and your workspaces are right where you left them.",
    submitLabel: "Sign in",
    submittingLabel: "Signing in...",
    fields: ["email", "password"],
    passwordAutoComplete: "current-password",
    showPasswordStrength: false,
    showRememberMe: true,
    showForgotPassword: true,
    switchPrompt: "Don't have an account?",
    switchLabel: "Sign up",
    path: "/auth/login",
  },
  signup: {
    tabLabel: "Create account",
    heading: "Create your account",
    subcopy: "Start collecting what you read into a workspace of your own.",
    posterTitle: "Start your library today.",
    posterCopy: "Save a useful passage with its source, then organize it into a workspace of your own.",
    submitLabel: "Create account",
    submittingLabel: "Creating account...",
    fields: ["fullName", "email", "password", "workspaceName"],
    passwordAutoComplete: "new-password",
    showPasswordStrength: true,
    showRememberMe: false,
    showForgotPassword: false,
    switchPrompt: "Already have an account?",
    switchLabel: "Sign in",
    path: "/auth/register",
  },
};
