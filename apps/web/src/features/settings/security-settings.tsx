"use client";

import { useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MIN_PASSWORD_LENGTH } from "@/features/auth/validation";
import { SettingsField } from "@/features/settings/settings-layout";
import { updateAccount } from "@/features/settings/update-account";

function PasswordInput({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative">
      <Input
        id={id}
        type={visible ? "text" : "password"}
        autoComplete="new-password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="pr-10"
      />
      <button
        type="button"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground"
      >
        <Icon aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}

export function SecuritySettings() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (password.length < MIN_PASSWORD_LENGTH) return setError(`Use at least ${MIN_PASSWORD_LENGTH} characters.`);
    if (password !== confirm) return setError("The passwords do not match.");
    setSaving(true);
    setError("");
    const message = await updateAccount({ password });
    setSaving(false);
    if (message) return setError(message);
    setPassword("");
    setConfirm("");
    toast.success("Password changed");
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="mb-1">
        <h3 className="text-sm font-semibold">Password</h3>
        <p className="text-xs text-muted-foreground">At least {MIN_PASSWORD_LENGTH} characters.</p>
      </div>
      <div className="divide-y divide-border">
        <SettingsField label="New password" htmlFor="new-password">
          <PasswordInput id="new-password" value={password} onChange={setPassword} />
        </SettingsField>
        <SettingsField label="Confirm new password" htmlFor="confirm-password">
          <PasswordInput id="confirm-password" value={confirm} onChange={setConfirm} />
          {error && (
            <p role="alert" className="mt-1.5 text-sm text-destructive">
              {error}
            </p>
          )}
        </SettingsField>
      </div>
      <div className="flex justify-end border-t border-border pt-4">
        <Button type="submit" disabled={saving || !password}>
          {saving ? "Changing…" : "Change password"}
        </Button>
      </div>
    </form>
  );
}
