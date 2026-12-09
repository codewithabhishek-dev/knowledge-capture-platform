"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Kbd } from "@/components/layout/kbd";
import { useShortcutLabel } from "@/components/layout/search-trigger";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { greetingForHour } from "@/features/dashboard/greeting";
import { useAuthSession } from "@/hooks/use-auth-session";

// Greeting plus a search field. Submitting hands the text to the captures page, which already
// runs the full-text search with its filters, loading and empty states.
export function DashboardWelcome({ actions }: { actions?: ReactNode }) {
  const router = useRouter();
  const { user } = useAuthSession();
  const shortcut = useShortcutLabel();
  const [query, setQuery] = useState("");
  const firstName = user?.name?.split(/\s+/)[0];

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const q = query.trim();
    router.push(q ? `/app/captures?q=${encodeURIComponent(q)}` : "/app/captures");
  }

  return (
    <section aria-labelledby="welcome-heading" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
       <div className="space-y-1">
        <h1 id="welcome-heading" className="text-2xl font-semibold tracking-tight">
          {greetingForHour(new Date().getHours())}
          {firstName ? `, ${firstName}` : ""}
        </h1>
        <p className="text-sm text-muted-foreground">Your knowledge, organized.</p>
       </div>
       {actions}
      </div>
      <form onSubmit={handleSubmit} role="search" className="w-full">
        <InputGroup className="h-10 bg-glass-field">
          <InputGroupAddon>
            <Search aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your captures"
            aria-label="Search your captures"
          />
          <InputGroupAddon align="inline-end" className="hidden sm:flex">
            <Kbd title="Open quick search anywhere">{shortcut}</Kbd>
          </InputGroupAddon>
        </InputGroup>
      </form>
    </section>
  );
}
