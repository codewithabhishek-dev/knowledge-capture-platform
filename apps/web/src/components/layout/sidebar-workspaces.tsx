"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Folder, MoreHorizontal, Plus, Trash2 } from "lucide-react";
import type { Workspace } from "@knowledge-capture/shared";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SidebarMenuAction, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";
import { SidebarListSection } from "@/components/layout/sidebar-list-section";
import { DeleteWorkspaceDialog } from "@/features/workspaces/delete-workspace-dialog";
import { useWorkspaces } from "@/features/workspaces/use-workspaces";
import { workspaceHref } from "@/lib/dashboard-navigation";

export function SidebarWorkspaces({ onCreate }: { onCreate: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  // The selected workspace lives in the URL so views are shareable and survive reloads.
  const activeId = useSearchParams().get("workspace");
  const { data, isLoading, error, refetch } = useWorkspaces();
  const [deleting, setDeleting] = useState<Workspace | null>(null);
  const onlyWorkspace = data?.length === 1;

  return (
    <>
      <SidebarListSection
        title="Workspaces"
        isLoading={isLoading}
        error={error}
        onRetry={() => void refetch()}
        isEmpty={!data?.length}
        emptyText="No workspaces yet."
        action={{ label: "Create workspace", icon: <Plus />, onClick: onCreate }}
      >
        {data?.map((workspace) => {
          const active = pathname === "/app/captures" && activeId === workspace.id;
          return (
            <SidebarMenuItem key={workspace.id}>
              <SidebarMenuButton asChild isActive={active} tooltip={workspace.name}>
                <Link href={workspaceHref(workspace.id)} aria-current={active ? "page" : undefined}>
                  <Folder aria-hidden="true" />
                  <span>{workspace.name}</span>
                </Link>
              </SidebarMenuButton>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <SidebarMenuAction showOnHover aria-label={`Actions for ${workspace.name}`}>
                    <MoreHorizontal aria-hidden="true" />
                  </SidebarMenuAction>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="right" align="start">
                  {/* The API refuses (409) to delete the only workspace; say so up front. */}
                  <DropdownMenuItem
                    variant="destructive"
                    disabled={onlyWorkspace}
                    title={onlyWorkspace ? "Your only workspace cannot be deleted" : undefined}
                    onSelect={() => setDeleting(workspace)}
                  >
                    <Trash2 aria-hidden="true" />
                    Delete workspace
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </SidebarMenuItem>
          );
        })}
      </SidebarListSection>
      {deleting && (
        <DeleteWorkspaceDialog
          workspace={deleting}
          open
          onOpenChange={(open) => !open && setDeleting(null)}
          // A view filtered to the deleted workspace would only 404, so leave it.
          onDeleted={(deleted) => deleted.id === activeId && router.replace("/app/captures")}
        />
      )}
    </>
  );
}
