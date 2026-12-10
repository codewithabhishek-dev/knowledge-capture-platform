"use client";

import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuSkeleton,
} from "@/components/ui/sidebar";

interface SidebarListSectionProps {
  title: string;
  isLoading: boolean;
  error: Error | null;
  onRetry: () => void;
  isEmpty: boolean;
  emptyText: string;
  /** Optional header action, e.g. a create button. */
  action?: { label: string; icon: ReactNode; onClick: () => void };
  /** Rendered after the list, whatever its state (e.g. a link to the management page). */
  footer?: ReactNode;
  children: ReactNode;
}

// Shared by the workspace and tag lists: collapsible group with loading, error and empty states.
export function SidebarListSection({
  title,
  isLoading,
  error,
  onRetry,
  isEmpty,
  emptyText,
  action,
  footer,
  children,
}: SidebarListSectionProps) {
  return (
    <Collapsible defaultOpen className="group/collapsible">
      <SidebarGroup>
        <SidebarGroupLabel asChild>
          <CollapsibleTrigger className="cursor-pointer">
            {title}
            <ChevronRight
              aria-hidden="true"
              className="ml-1 size-3.5 transition-transform duration-150 group-data-[state=open]/collapsible:rotate-90"
            />
          </CollapsibleTrigger>
        </SidebarGroupLabel>
        {action && (
          <SidebarGroupAction title={action.label} aria-label={action.label} data-close-sidebar onClick={action.onClick}>
            {action.icon}
          </SidebarGroupAction>
        )}
        <CollapsibleContent>
          <SidebarGroupContent>
            {isLoading ? (
              <SidebarMenu aria-busy="true">
                {[0, 1, 2].map((key) => (
                  <SidebarMenuSkeleton key={key} />
                ))}
              </SidebarMenu>
            ) : error ? (
              <div role="alert" className="space-y-1 px-2 py-1 text-xs text-destructive">
                <p>{error.message}</p>
                <Button variant="ghost" size="xs" onClick={onRetry}>
                  Retry
                </Button>
              </div>
            ) : isEmpty ? (
              <p className="px-2 py-1 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
                {emptyText}
              </p>
            ) : (
              <SidebarMenu>{children}</SidebarMenu>
            )}
            {footer}
          </SidebarGroupContent>
        </CollapsibleContent>
      </SidebarGroup>
    </Collapsible>
  );
}
