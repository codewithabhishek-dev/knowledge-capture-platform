"use client";

import { useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AUTH_MODES,
  FIELD_DEFINITIONS,
  type AuthMode,
  type FieldName,
} from "@/features/auth/auth-config";
import type { AuthResult } from "@/features/auth/auth-actions";
import { PasswordField } from "@/features/auth/password-field";
import { PasswordStrength } from "@/features/auth/password-strength";
import { TextField } from "@/features/auth/text-field";
import { useRememberedEmail } from "@/features/auth/use-remembered-email";
import {
  EMPTY_VALUES,
  validateField,
  validateForm,
  type FieldErrors,
  type FormValues,
} from "@/features/auth/validation";

interface AuthFormProps {
  mode: AuthMode;
  /** Blocks submitting while the parent is still checking for an existing session. */
  disabled?: boolean;
  onSubmit: (mode: AuthMode, values: FormValues) => Promise<AuthResult>;
  onForgotPassword: (email: string) => Promise<AuthResult>;
}

type Feedback = { mode: AuthMode; errors: FieldErrors; tone: "error" | "info"; message: string };

const NO_FEEDBACK = (mode: AuthMode): Feedback => ({ mode, errors: {}, tone: "info", message: "" });

const CONFIRM_EMAIL_MESSAGE =
  "Check your email for a confirmation link. It will return you to the page you were opening.";

export function AuthForm({ mode, disabled = false, onSubmit, onForgotPassword }: AuthFormProps) {
  const config = AUTH_MODES[mode];
  const [typedValues, setValues] = useState<FormValues>(EMPTY_VALUES);
  const [emailEdited, setEmailEdited] = useState(false);
  const [feedbackState, setFeedback] = useState<Feedback>(NO_FEEDBACK(mode));
  const [submitting, setSubmitting] = useState(false);
  const [remember, setRemember] = useState(true);
  const { rememberedEmail, remember: saveEmail } = useRememberedEmail();
  const formRef = useRef<HTMLFormElement>(null);
  // Show the remembered email until the user types their own, without copying it into state.
  const values = emailEdited ? typedValues : { ...typedValues, email: rememberedEmail };

  // Feedback belongs to the mode it was produced in; switching modes shows a clean form.
  const feedback = feedbackState.mode === mode ? feedbackState : NO_FEEDBACK(mode);
  const busy = submitting || disabled;

  function setField(name: FieldName, value: string) {
    if (name === "email") setEmailEdited(true);
    setValues({ ...values, [name]: value });
    // Re-check only a field that is already showing an error, so typing is not nagged at.
    if (feedback.errors[name]) {
      setFeedback({ ...feedback, errors: { ...feedback.errors, [name]: validateField(mode, name, value) } });
    }
  }

  function checkOnBlur(name: FieldName) {
    // Skip untouched empty fields so tabbing through the form doesn't flag everything.
    if (!values[name]) return;
    setFeedback({ ...feedback, errors: { ...feedback.errors, [name]: validateField(mode, name, values[name]) } });
  }

  async function runAction(action: () => Promise<AuthResult>, onDone?: (result: AuthResult) => void) {
    setSubmitting(true);
    const result = await action();
    setSubmitting(false);
    if (result.status === "error") {
      setFeedback({ mode, errors: {}, tone: "error", message: result.message });
    } else if (result.status === "confirm-email") {
      setFeedback({ mode, errors: {}, tone: "info", message: CONFIRM_EMAIL_MESSAGE });
    }
    onDone?.(result);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const errors = validateForm(mode, values);
    const firstInvalid = config.fields.find((name) => errors[name]);
    if (firstInvalid) {
      setFeedback({ mode, errors, tone: "error", message: "" });
      formRef.current?.querySelector<HTMLElement>(`#auth-${firstInvalid}`)?.focus();
      return;
    }

    await runAction(
      () => onSubmit(mode, values),
      (result) => {
        if (mode === "signin" && result.status === "success") {
          saveEmail(remember ? values.email.trim() : null);
        }
      },
    );
  }

  async function handleForgotPassword() {
    const emailError = validateField(mode, "email", values.email);
    if (emailError) {
      setFeedback({ mode, errors: { email: emailError }, tone: "error", message: "" });
      formRef.current?.querySelector<HTMLElement>("#auth-email")?.focus();
      return;
    }
    await runAction(
      () => onForgotPassword(values.email),
      (result) => {
        if (result.status === "success") {
          setFeedback({
            mode,
            errors: {},
            tone: "info",
            message: "If an account exists for that email, a password reset link is on its way.",
          });
        }
      },
    );
  }

  function renderField(name: FieldName) {
    const definition = FIELD_DEFINITIONS[name];
    const common = {
      id: `auth-${name}`,
      label: definition.label,
      value: values[name],
      error: feedback.errors[name],
      placeholder: definition.placeholder,
      disabled: submitting,
      onChange: (event: { target: { value: string } }) => setField(name, event.target.value),
      onBlur: () => checkOnBlur(name),
    };

    switch (definition.type) {
      case "password":
        return (
          <>
            <PasswordField
              {...common}
              autoComplete={config.passwordAutoComplete}
              describedBy={config.showPasswordStrength ? "auth-password-strength" : undefined}
            />
            {config.showPasswordStrength && (
              <PasswordStrength id="auth-password-strength" password={values.password} />
            )}
          </>
        );
      default:
        return (
          <TextField
            {...common}
            type={definition.type}
            autoComplete={definition.autoComplete}
            autoCapitalize={name === "email" ? "none" : undefined}
            spellCheck={name === "email" ? false : undefined}
          />
        );
    }
  }

  return (
    <div>
      <div aria-live="polite" role={feedback.tone === "error" ? "alert" : "status"}>
        {feedback.message && (
          <p
            className={
              feedback.tone === "error"
                ? "mb-5 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
                : "mb-5 rounded-lg border border-emerald-400/30 bg-emerald-400/10 p-3 text-sm text-emerald-200"
            }
          >
            {feedback.message}
          </p>
        )}
      </div>

      <form ref={formRef} onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Fields are driven by the mode config; sign-up-only fields animate in and out. */}
        <AnimatePresence initial={false}>
          {config.fields.map((name) => (
            <motion.div
              key={name}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
              // Padding + negative margin keep focus rings from being clipped by the height animation.
              className="-mx-1 overflow-hidden px-1 py-0.5"
            >
              {renderField(name)}
            </motion.div>
          ))}
        </AnimatePresence>

        {(config.showRememberMe || config.showForgotPassword) && (
          <div className="flex items-center justify-between gap-3 text-sm">
            {config.showRememberMe && (
              <label className="flex cursor-pointer items-center gap-2 text-muted-foreground">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                  className="size-4 accent-[var(--accent)]"
                />
                Remember me
              </label>
            )}
            {config.showForgotPassword && (
              <button
                type="button"
                onClick={handleForgotPassword}
                disabled={busy}
                className="rounded text-accent underline-offset-4 hover:underline disabled:opacity-50"
              >
                Forgot password?
              </button>
            )}
          </div>
        )}

        <Button type="submit" disabled={busy} aria-busy={submitting} className="h-11 w-full text-sm font-semibold">
          {submitting && <Loader2 aria-hidden className="size-4 animate-spin" />}
          {submitting ? config.submittingLabel : config.submitLabel}
        </Button>
      </form>
    </div>
  );
}
