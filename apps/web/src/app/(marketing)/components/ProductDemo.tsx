"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const capturedText =
  "A useful idea is easier to revisit when it keeps the context of where it came from.";
const articleTitle = "How good questions make knowledge easier to find";
const workspaces = ["AI & Machine Learning", "Backend Development", "Useful Resources"];

type DemoView = "article" | "dashboard";

export default function ProductDemo() {
  const [view, setView] = useState<DemoView>("article");
  const [selected, setSelected] = useState(false);
  const [workspace, setWorkspace] = useState(workspaces[0]);
  const [savedWorkspace, setSavedWorkspace] = useState("");
  const [dashboardWorkspace, setDashboardWorkspace] = useState(workspaces[0]);
  const [showAllCaptures, setShowAllCaptures] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const saveTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (saveTimer.current !== null) window.clearTimeout(saveTimer.current);
    },
    []
  );

  const saveCapture = () => {
    if (!selected || saving) return;
    setSaving(true);
    saveTimer.current = window.setTimeout(() => {
      saveTimer.current = null;
      setSavedWorkspace(workspace);
      setDashboardWorkspace(workspace);
      setShowAllCaptures(false);
      setSaved(true);
      setSaving(false);
      setView("dashboard");
    }, 420);
  };

  const replay = () => {
    if (saveTimer.current !== null) {
      window.clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    setView("article");
    setSelected(false);
    setWorkspace(workspaces[0]);
    setSavedWorkspace("");
    setDashboardWorkspace(workspaces[0]);
    setShowAllCaptures(false);
    setSaving(false);
    setSaved(false);
  };

  return (
    <div
      className="relative w-full overflow-hidden rounded-md border border-line-strong bg-glass shadow-[inset_0_1px_rgba(255,255,255,0.05),0_28px_70px_-48px_rgba(0,0,0,0.95)]"
      role="region"
      aria-label="Interactive product preview"
    >
      <div className="grid h-[38px] grid-cols-[60px_minmax(0,1fr)_60px] items-center border-b border-white/[0.08] bg-[#17191e] px-3 max-[600px]:h-[33px] max-[600px]:grid-cols-[35px_minmax(0,1fr)_44px] max-[600px]:px-2">
        <div className="flex gap-[5px]" aria-hidden="true">
          <span className="size-[6px] rounded-full bg-[#687064]" />
          <span className="size-[6px] rounded-full bg-[#788070]" />
          <span className="size-[6px] rounded-full bg-[#87907e]" />
        </div>
        <div className="flex w-[min(340px,100%)] items-center justify-self-center gap-[7px] overflow-hidden whitespace-nowrap rounded-md border border-white/10 bg-[#101216] px-[9px] py-[5px] text-[10px] text-secondary-foreground max-[600px]:px-[6px] max-[600px]:py-1 max-[600px]:text-[9px]">
          <span className="text-[10px] text-brand" aria-hidden="true">⌑</span>
          fieldnotes.example / good-questions
        </div>
        <span className="justify-self-end font-mono text-[9px] font-medium tracking-[0.07em] text-muted-foreground">PREVIEW</span>
      </div>

      <Tabs value={view} onValueChange={(value) => setView(value === "dashboard" ? "dashboard" : "article")} className="gap-0">
      <div className="flex h-12 items-center justify-between border-b border-white/[0.08] bg-white/[0.035] px-4 max-[600px]:h-[43px] max-[600px]:px-[9px]">
        <div className="flex items-center gap-2 text-xs font-semibold text-foreground max-[600px]:gap-[6px] max-[600px]:text-[10px]">
          <span className="grid size-[21px] shrink-0 place-items-center rounded-md border border-[rgba(200,223,168,0.22)] bg-[#222720] text-[8px] font-bold text-brand" aria-hidden="true">K</span>
          <span>Knowledge Capture</span>
        </div>
        <div className="flex items-center gap-1 max-[600px]:gap-px">
          <TabsList className="h-8 bg-secondary-surface p-0.5">
          <TabsTrigger value="article" className="h-7 px-[9px] text-[11px] data-active:bg-glass-raised data-active:text-foreground max-[600px]:px-[6px] max-[600px]:text-[9px]">
            Article
          </TabsTrigger>
          <TabsTrigger value="dashboard" disabled={!saved} className="h-7 px-[9px] text-[11px] data-active:bg-glass-raised data-active:text-foreground max-[600px]:px-[6px] max-[600px]:text-[9px]">
            Library{saved ? " · 1" : ""}
          </TabsTrigger>
          </TabsList>
          <Button type="button" variant="ghost" size="sm" className="h-8 px-[9px] text-[11px] font-normal text-secondary-foreground max-[600px]:px-[6px] max-[600px]:text-[9px]" onClick={replay}>
            Reset
          </Button>
        </div>
      </div>

      <TabsContent value="article" className="m-0">
        <div className="relative grid min-h-[440px] grid-cols-[minmax(0,1fr)_145px] bg-white/[0.018] max-[960px]:min-h-[410px] max-[960px]:grid-cols-[minmax(0,1fr)_110px] max-[600px]:min-h-0 max-[600px]:grid-cols-1">
          <article className="min-w-0 px-5 pb-[26px] pl-[31px] pt-[25px] max-[960px]:pl-[21px] max-[600px]:px-[15px] max-[600px]:pb-[19px] max-[600px]:pt-[17px]">
            <div className="flex items-center gap-2 font-serif text-[11px] font-semibold tracking-[0.075em] text-secondary-foreground">
              <span className="grid size-5 shrink-0 place-items-center rounded-md border border-[rgba(200,223,168,0.2)] bg-[#222720] font-serif text-[9px] text-brand">F</span>
              <span>FIELD NOTES</span>
              <span className="ml-auto font-sans text-[10px] font-normal tracking-normal text-muted-foreground">6 min read</span>
            </div>
            <p className="mt-[25px] font-mono text-[11px] font-medium tracking-[0.09em] text-[#c4cfb2] max-[600px]:mt-[19px] max-[600px]:text-[9px]">
              LEARNING / PERSONAL KNOWLEDGE
            </p>
            <h2 className="mt-[9px] max-w-[470px] font-serif text-[clamp(24px,2.55vw,32px)] font-medium leading-[1.12] tracking-[-0.04em] text-foreground max-[600px]:text-[clamp(22px,6.5vw,29px)]">
              {articleTitle}
            </h2>
            <p className="mt-[9px] flex gap-[7px] text-[11px] text-muted-foreground">Maya Chen <span>·</span> 8 min ago</p>
            <p className="mt-4 max-w-[450px] font-serif text-sm leading-[1.75] text-secondary-foreground max-[600px]:text-[13px]">
              The most durable notes do more than record information. They keep
              the reason a passage felt worth saving in the first place.
            </p>
            <Button
              type="button"
              variant="ghost"
              className={`group relative mt-[13px] h-auto w-full justify-start whitespace-normal select-text border border-white/10 border-l-2 bg-white/[0.055] px-[13px] py-3 text-left font-serif text-sm leading-[1.6] text-foreground transition-[border-color,background-color] duration-150 hover:border-white/20 hover:border-l-accent hover:bg-white/[0.09] max-[600px]:text-[13px] ${
                selected ? "border-white/20 border-l-accent bg-white/[0.09]" : "border-l-[#737b6d]"
              }`}
              onClick={() => setSelected(true)}
              aria-pressed={selected}
              aria-label="Select sample passage to capture"
            >
              {capturedText}
              <span className="mt-[7px] block font-sans text-[10px] text-[#c4cfb2] opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-aria-pressed:opacity-100" aria-hidden="true">
                Select to capture ↗
              </span>
            </Button>
            <p className="mt-[13px] max-w-[450px] font-serif text-sm leading-[1.75] text-secondary-foreground max-[600px]:text-[13px]">
              Keep the idea, keep its source, and bring it back when you need it.
            </p>
            {selected && (
              <div className="absolute right-[13px] top-[58px] z-[3] w-[min(290px,calc(100%-24px))] animate-popup-in rounded-md border border-line-strong bg-[rgba(27,30,36,0.96)] p-[13px] shadow-[0_18px_42px_rgba(0,0,0,0.5)] backdrop-blur-[18px] max-[960px]:w-[260px] max-[600px]:relative max-[600px]:right-auto max-[600px]:top-auto max-[600px]:mt-[13px] max-[600px]:w-full motion-reduce:animate-none" role="group" aria-label="Save selected text">
                <div className="flex items-center gap-[9px] border-b border-line pb-[10px]">
                  <span className="grid size-[21px] shrink-0 place-items-center rounded-md border border-[rgba(200,223,168,0.22)] bg-[#222720] text-[8px] font-bold text-brand" aria-hidden="true">K</span>
                  <div>
                    <strong className="block text-xs font-semibold text-[#e7e9e1]">Save selected passage</strong>
                    <small className="mt-[3px] block text-[10px] text-[#899084]">Chrome extension · fieldnotes.example</small>
                  </div>
                </div>
                <p className="mt-[11px] font-mono text-[10px] font-medium tracking-[0.08em] text-secondary-foreground">CHOOSE A WORKSPACE</p>
                <div className="mt-[6px] grid gap-[3px]">
                  {workspaces.map((item) => (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      key={item}
                      className={`grid h-auto min-h-[34px] w-full grid-cols-[20px_minmax(0,1fr)_14px] justify-start gap-2 rounded-md border px-[7px] text-left text-[11px] text-[#b9bdb3] transition-[border-color,background-color,color] duration-[140ms] hover:border-white/[0.14] hover:bg-glass-raised hover:text-foreground ${
                        workspace === item ? "border-white/[0.14] bg-glass-raised text-foreground" : "border-transparent bg-transparent"
                      }`}
                      onClick={() => setWorkspace(item)}
                      aria-pressed={workspace === item}
                    >
                      <span className="grid size-[19px] place-items-center rounded-md bg-[#262a24] text-[10px] font-semibold text-secondary-foreground" aria-hidden="true">
                        {item === "AI & Machine Learning" ? "A" : item === "Backend Development" ? "B" : "R"}
                      </span>
                      {item}
                      <span className="text-center text-[10px] text-brand" aria-hidden="true">
                        {workspace === item ? "✓" : ""}
                      </span>
                    </Button>
                  ))}
                </div>
                <Button
                  type="button"
                  className="mt-[9px] h-[35px] w-full rounded-md border border-brand bg-brand text-[11px] font-semibold text-accent-ink hover:bg-[#d0dac0] disabled:cursor-wait"
                  onClick={saveCapture}
                  disabled={saving}
                  aria-live="polite"
                >
                  {saving ? (
                    <>
                      <span className="size-[10px] animate-spin rounded-full border border-[rgba(26,33,19,0.3)] border-t-accent-ink [animation-duration:600ms] motion-reduce:animate-none" aria-hidden="true" />
                      Saving…
                    </>
                  ) : (
                    <>Save capture <span aria-hidden="true">↗</span></>
                  )}
                </Button>
                <p className="mt-2 text-center text-[10px] text-[#858b80]">A local preview · no account needed</p>
              </div>
            )}
          </article>
          <aside className="mr-[14px] self-center border-l border-white/10 py-[9px] pl-[13px] max-[600px]:hidden" aria-hidden="true">
            <span className="font-mono text-[10px] font-medium tracking-[0.1em] text-[#c4cfb2]">TRY IT</span>
            <p className="mt-2 text-[11px] leading-[1.6] text-secondary-foreground">Choose the passage you want to keep.</p>
            <div className="mt-3 h-px w-[21px] bg-white/[0.17]" />
            <p className="mt-2 text-[10px] leading-[1.6] text-muted-foreground">The original source<br />stays attached.</p>
          </aside>
        </div>
      </TabsContent>
      <TabsContent value="dashboard" className="m-0">
        <section className="grid min-h-[440px] animate-scene-in grid-cols-[175px_minmax(0,1fr)] bg-white/[0.02] max-[600px]:min-h-[360px] max-[600px]:grid-cols-[107px_minmax(0,1fr)] max-[370px]:grid-cols-[93px_minmax(0,1fr)] motion-reduce:animate-none" aria-label="Demo knowledge workspace">
          <aside className="border-r border-line bg-white/[0.025] px-[11px] py-5 max-[600px]:px-[6px] max-[600px]:py-4">
            <p className="px-2 font-mono text-[10px] font-medium tracking-[0.09em] text-muted-foreground">LIBRARY</p>
            <Button
              type="button"
              variant="ghost"
              className={`mt-[6px] h-auto min-h-[31px] w-full justify-start gap-2 rounded-md border px-[7px] text-left text-[11px] text-secondary-foreground transition-colors duration-[140ms] hover:bg-glass-raised hover:text-foreground max-[600px]:gap-1 max-[600px]:px-1 max-[600px]:text-[8px] ${
                showAllCaptures ? "bg-glass-raised text-foreground" : "border-transparent bg-transparent"
              }`}
              onClick={() => setShowAllCaptures(true)}
            >
              <span aria-hidden="true">▤</span>
              All captures
              <small className="ml-auto text-[7px] text-[#a5b494]">{saved ? "1" : "0"}</small>
            </Button>
            <p className="mt-[19px] px-2 font-mono text-[10px] font-medium tracking-[0.09em] text-muted-foreground">WORKSPACES</p>
            {workspaces.map((item) => (
              <Button
                type="button"
                variant="ghost"
                key={item}
                className={`mt-[6px] h-auto min-h-[31px] w-full justify-start gap-2 rounded-md border px-[7px] text-left text-[11px] text-secondary-foreground transition-colors duration-[140ms] hover:bg-glass-raised hover:text-foreground max-[600px]:gap-1 max-[600px]:px-1 max-[600px]:text-[8px] ${
                  !showAllCaptures && dashboardWorkspace === item ? "bg-glass-raised text-foreground" : "border-transparent bg-transparent"
                }`}
                onClick={() => {
                  setDashboardWorkspace(item);
                  setShowAllCaptures(false);
                }}
              >
                <span aria-hidden="true">◫</span>
                {item}
                {saved && savedWorkspace === item && <small className="ml-auto text-[7px] text-[#a5b494]">1</small>}
              </Button>
            ))}
          </aside>
          <div className="relative min-w-0 p-6 max-[600px]:px-[10px] max-[600px]:py-4">
            <div className="flex items-center justify-between gap-[9px] border-b border-line pb-[13px]">
              <div>
                <p className="font-mono text-[10px] font-medium tracking-[0.08em] text-muted-foreground">YOUR WORKSPACE</p>
                <h2 className="mt-[5px] max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-lg font-semibold tracking-[-0.025em] text-foreground max-[600px]:text-sm max-[370px]:text-[13px]">
                  {showAllCaptures ? "All captures" : dashboardWorkspace}
                </h2>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded-md border border-line px-2 py-[5px] text-[10px] text-[#a1a69b]">
                {saved && (showAllCaptures || dashboardWorkspace === savedWorkspace)
                  ? "1 capture"
                  : "No captures"}
              </span>
            </div>
            {saved && (showAllCaptures || dashboardWorkspace === savedWorkspace) ? (
              <article className="mt-4 animate-scene-in rounded-md border border-white/[0.11] bg-white/[0.045] p-[14px] max-[600px]:p-[9px] motion-reduce:animate-none">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-medium tracking-[0.08em] text-[#b6c69d]">SELECTED TEXT</span>
                  <span className="flex items-center gap-[5px] text-[10px] text-[#c4d4ae]"><span className="size-[5px] rounded-full bg-brand" /> Saved</span>
                </div>
                <blockquote className="mt-3 font-serif text-sm leading-[1.55] text-[#e0e2d9] max-[600px]:text-[13px]">“{capturedText}”</blockquote>
                <div className="mt-[14px] grid grid-cols-[21px_minmax(0,1fr)_15px] items-center gap-[9px] border-t border-line pt-[10px] max-[600px]:gap-[5px]">
                  <span className="grid size-[19px] place-items-center rounded-md border border-[rgba(200,223,168,0.2)] bg-[#222720] font-serif text-[8px] text-brand">F</span>
                  <div>
                    <strong className="block overflow-hidden text-ellipsis whitespace-nowrap text-[11px] font-semibold text-[#cbd0c5] max-[600px]:text-[9px]">{articleTitle}</strong>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9px] text-[#858b80] max-[600px]:text-[8px]">
                      <small>fieldnotes.example</small>
                      <span aria-hidden="true">·</span>
                      <small>Saved just now</small>
                    </div>
                  </div>
                  <span className="text-[9px] text-[#92988d]" aria-hidden="true">↗</span>
                </div>
              </article>
            ) : (
              <div className="flex min-h-[205px] flex-col items-center justify-center text-center text-[11px] text-secondary-foreground">
                <span className="text-[23px] text-[#aab69b]" aria-hidden="true">⌕</span>
                <p>No captures in this workspace yet.</p>
                <Button type="button" variant="link" size="sm" className="mt-[9px] h-auto p-0 text-[10px] text-brand" onClick={() => setView("article")}>
                  Back to the article
                </Button>
              </div>
            )}
            {saved && (
              <div className="absolute bottom-[13px] right-[15px] flex animate-scene-in items-center gap-[6px] rounded-md border border-[rgba(200,223,168,0.18)] bg-[#1b2117] px-[9px] py-[7px] text-[10px] text-[#cedbbc] max-[600px]:bottom-[6px] max-[600px]:right-[6px] max-[600px]:text-[9px] motion-reduce:animate-none" role="status">
                <span className="grid size-[13px] place-items-center rounded-md bg-[#2a3421] text-[8px] text-brand" aria-hidden="true">✓</span>
                Capture saved to {savedWorkspace}
              </div>
            )}
          </div>
        </section>
      </TabsContent>
      </Tabs>
      <div className="flex min-h-[30px] items-center justify-between border-t border-white/[0.08] bg-[#111310] px-[14px] font-mono text-[9px] tracking-[0.035em] text-muted-foreground">
        <span className="flex items-center gap-[7px] text-[#b4c29f]"><span className="size-[5px] rounded-full bg-brand" /> LOCAL DEMO</span>
        <span>Sample content only</span>
      </div>
    </div>
  );
}
