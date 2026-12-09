"use client";

import { useEffect } from "react";
import Link from "next/link";
import { CheckCircle2, Library, LayoutDashboard } from "lucide-react";
import { PageContainer } from "@/components/shared/page-container";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EXTENSION_CONNECTED_FLAG } from "@/features/extension/connection-flag";
import { setLocalFlag } from "@/hooks/use-local-flag";

export const NEXT_STEPS = [
  "Select text on any webpage.",
  "Right-click and choose “Save to Knowledge Capture”.",
  "Review the selected content in the capture window.",
  "Choose a workspace and tags.",
  "Click Save. The capture appears in your library.",
];

// Shown in a normal tab by the extension once its authorization has completed. It holds no
// tokens or codes, so reloading it is harmless.
export function ExtensionConnected() {
  useEffect(() => setLocalFlag(EXTENSION_CONNECTED_FLAG, true), []);

  return (
    <PageContainer className="max-w-2xl">
      <Card>
        <CardHeader>
          <CheckCircle2 className="size-8 text-foreground" aria-hidden="true" />
          <CardTitle role="status" className="text-xl">
            Chrome extension connected successfully!
          </CardTitle>
          <CardDescription>You can now save knowledge from any page you visit.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
            {NEXT_STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href="/app">
                <LayoutDashboard aria-hidden="true" /> Go to dashboard
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/app/captures">
                <Library aria-hidden="true" /> Open your library
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </PageContainer>
  );
}
