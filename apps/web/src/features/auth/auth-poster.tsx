import { InteractiveHeroShowcase } from "@/components/landing/interactive-hero-showcase";
import { AUTH_MODES, type AuthMode } from "@/features/auth/auth-config";

/**
 * Left-hand panel on desktop, page background below lg: the landing page's tilted product window on the same page background,
 * bleeding off the panel edges like a poster. The window is reused, not copied, so the two
 * pages cannot drift apart.
 */
export function AuthPoster({ mode, interactive }: { mode: AuthMode; interactive: boolean }) {
  const { posterTitle, posterCopy } = AUTH_MODES[mode];

  return (
    <div className="relative isolate flex w-full flex-col overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_50%_7%,rgba(198,212,178,0.095),transparent_41%),linear-gradient(180deg,rgba(255,255,255,0.018),transparent_58%)]"
      />
      {/* Copy is desktop-only: as a mobile background it would compete with the form's own heading. */}
      <div className="hidden px-14 pt-28 lg:block">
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
      {/* Below lg: a wide, softened copy centred behind the form. From lg: runs off the panel edges. */}
      <div className="relative left-1/2 w-[900px] -translate-x-1/2 pt-10 opacity-70 blur-[2px] lg:left-0 lg:mt-10 lg:-mr-24 lg:w-[calc(100%+6rem)] lg:translate-x-0 lg:pt-0 lg:opacity-100 lg:blur-none">
        <InteractiveHeroShowcase interactive={interactive} />
      </div>
    </div>
  );
}
