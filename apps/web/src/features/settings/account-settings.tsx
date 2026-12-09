"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MIN_PASSWORD_LENGTH } from "@/features/auth/validation";
import { useAuthSession } from "@/hooks/use-auth-session";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

const SERVICE_UNREACHABLE = "We could not reach the sign-in service. Try again.";

async function updateAccount(attributes: { data: { full_name: string } } | { password: string }) {
  try {
    const { error } = await createSupabaseBrowserClient().auth.updateUser(attributes);
    return error?.message ?? null;
  } catch {
    return SERVICE_UNREACHABLE;
  }
}

function ProfileForm({ name: initialName, email }: { name: string; email: string }) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const trimmed = name.trim();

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
    <form onSubmit={handleSubmit} noValidate className="grid max-w-md gap-4">
      <div className="grid gap-2">
        <Label htmlFor="account-name">Full name</Label>
        <Input
          id="account-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "account-name-error" : undefined}
        />
        {error && (
          <p id="account-name-error" role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="account-email">Email</Label>
        <Input id="account-email" value={email} readOnly disabled />
      </div>
      <Button type="submit" disabled={saving || trimmed === initialName} className="w-fit">
        {saving ? "Saving…" : "Save changes"}
      </Button>
    </form>
  );
}

function PasswordForm() {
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
    <form onSubmit={handleSubmit} noValidate className="grid max-w-md gap-4" aria-labelledby="password-heading">
      <h3 id="password-heading" className="text-sm font-medium">
        Change password
      </h3>
      <div className="grid gap-2">
        <Label htmlFor="new-password">New password</Label>
        <Input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="confirm-password">Confirm new password</Label>
        <Input id="confirm-password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" variant="outline" disabled={saving || !password} className="w-fit">
        {saving ? "Changing…" : "Change password"}
      </Button>
    </form>
  );
}

export function AccountSettings() {
  const { user } = useAuthSession();
  if (!user) return null;
  return (
    <div className="grid gap-8">
      {/* Keyed by name so the field follows the saved value after Supabase reports the update. */}
      <ProfileForm key={user.name ?? ""} name={user.name ?? ""} email={user.email ?? ""} />
      <PasswordForm />
    </div>
  );
}
