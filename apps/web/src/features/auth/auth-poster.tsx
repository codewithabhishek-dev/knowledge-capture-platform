import { InteractiveHeroShowcase } from "@/components/landing/interactive-hero-showcase";
import { AUTH_MODES, type AuthMode } from "@/features/auth/auth-config";

/**
 * Left-hand panel: the landing page's tilted product window on the same page background,
 * bleeding off the panel edges like a poster. The window is reused, not copied, so the two
 * pages cannot drift apart.
 */
export function AuthPoster({ mode }: { mode: AuthMode }) {
  const { posterTitle, posterCopy } = AUTH_MODES[mode];

  return (
    <div className="relative isolate flex w-full flex-col overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_50%_7%,rgba(198,212,178,0.095),transparent_41%),linear-gradient(180deg,rgba(255,255,255,0.018),transparent_58%)]"
      />
      <div className="px-6 pt-10 sm:px-12 lg:px-14 lg:pt-28">
        {/* Keyed so the copy fades in again when the mode changes. */}
        <div key={mode} className="animate-popup-in">
          <p className="mb-4 font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-primary/80">
            Your personal library for the web
          </p>
          <h2 className="max-w-md text-4xl font-semibold leading-[1.05] tracking-[-0.05em] text-foreground sm:text-5xl">
            {posterTitle}
          </h2>
          <p className="mt-4 max-w-md text-[15px] leading-7 text-secondary-foreground">{posterCopy}</p>
        </div>
      </div>
      {/* Wider than the panel on desktop so the tilted window runs off its right and bottom edges. */}
      <div className="mt-10 w-full lg:-mr-24 lg:w-[calc(100%+6rem)]">
        <InteractiveHeroShowcase />
      </div>
    </div>
  );
}
