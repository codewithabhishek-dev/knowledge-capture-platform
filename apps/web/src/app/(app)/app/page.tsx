"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Workspace } from "@knowledge-capture/shared";

export default function AppPage() {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [loading, setLoading] = useState(true);

  const supabase = createSupabaseBrowserClient();

  useEffect(() => {
    const fetchWorkspaces = async () => {
      const { data } = await supabase
        .from("workspaces")
        .select("*")
        .order("created_at", { ascending: false });
      setWorkspaces(data || []);
      setLoading(false);
    };

    fetchWorkspaces();
  }, [supabase]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl font-semibold text-zinc-900 dark:text-white">Workspaces</h1>
        <a
          href="/app/workspace/new"
          className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors"
        >
          New Workspace
        </a>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        </div>
      ) : workspaces.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-zinc-600 dark:text-zinc-400 mb-4">No workspaces yet</p>
          <a
            href="/app/workspace/new"
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 transition-colors inline-block"
          >
            Create your first workspace
          </a>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {workspaces.map((workspace) => (
            <Link
              key={workspace.id}
              href={`/app/workspace/${workspace.id}`}
              className="p-6 bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
            >
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-white mb-2">
                {workspace.name}
              </h2>
              {workspace.description && (
                <p className="text-zinc-600 dark:text-zinc-400 text-sm line-clamp-2">
                  {workspace.description}
                </p>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}