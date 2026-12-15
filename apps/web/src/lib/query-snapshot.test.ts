// @vitest-environment jsdom

import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it } from "vitest";
import { clearSnapshots, persistSnapshots, restoreSnapshots } from "./query-snapshot";

const workspaces = [{ id: "w1", name: "Default" }];

describe("query snapshots", () => {
  beforeEach(() => window.localStorage.clear());

  it("restores the saved lists for the same user", async () => {
    const first = new QueryClient();
    const stop = persistSnapshots(first, "user-1");
    await first.fetchQuery({ queryKey: ["workspaces"], queryFn: async () => workspaces });
    stop();

    const second = new QueryClient();
    restoreSnapshots(second, "user-1");
    expect(second.getQueryData(["workspaces"])).toEqual(workspaces);
  });

  it("ignores a snapshot that belongs to another user", async () => {
    const first = new QueryClient();
    persistSnapshots(first, "user-1");
    await first.fetchQuery({ queryKey: ["workspaces"], queryFn: async () => workspaces });

    const second = new QueryClient();
    restoreSnapshots(second, "user-2");
    expect(second.getQueryData(["workspaces"])).toBeUndefined();
  });

  it("does not save other queries and clears on sign-out", async () => {
    const client = new QueryClient();
    persistSnapshots(client, "user-1");
    await client.fetchQuery({ queryKey: ["captures", "list"], queryFn: async () => [1] });
    await client.fetchQuery({ queryKey: ["tags"], queryFn: async () => [] });
    expect(window.localStorage.length).toBe(1);

    clearSnapshots();
    expect(window.localStorage.length).toBe(0);
  });

  it("drops a corrupt entry", () => {
    window.localStorage.setItem("kc:snapshot:tags", "{not json");
    restoreSnapshots(new QueryClient(), "user-1");
    expect(window.localStorage.getItem("kc:snapshot:tags")).toBeNull();
  });
});
