"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SettingsField } from "@/features/settings/settings-layout";
import { updateAccount } from "@/features/settings/update-account";

export function ProfileSettings({ name: savedName, email }: { name: string; email: string }) {
  const [name, setName] = useState(savedName);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const trimmed = name.trim();
  const unchanged = trimmed === savedName;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (trimmed.length < 2 || trimmed.length > 80) return setError("Use between 2 and 80 characters.");
    setSaving(true);
    setError("");
    const message = await updateAccount({ data: { full_name: trimmed } });
    setSaving(false);
    if (message) return setError(message);
    toast.success("Profile updated");
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <div className="divide-y divide-border">
        <SettingsField label="Full name" htmlFor="account-name" hint="Shown across the application.">
          <Input
            id="account-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="name"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "account-name-error" : undefined}
          />
          {error && (
            <p id="account-name-error" role="alert" className="mt-1.5 text-sm text-destructive">
              {error}
            </p>
          )}
        </SettingsField>
        {/* Plain text, not a disabled input: the email is how the user signs in and cannot be edited here. */}
        <SettingsField label="Email" hint="Used to sign in. Read-only.">
          <p className="truncate py-2 text-sm" title={email}>
            {email}
          </p>
        </SettingsField>
      </div>
      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="ghost" disabled={saving || unchanged} onClick={() => (setName(savedName), setError(""))}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving || unchanged}>
          {saving ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
