export function SectionHeading({
  eyebrow,
  title,
  description,
  id,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  id?: string;
}) {
  return (
    <div className="mb-9 max-w-[660px]">
      <p className="font-mono text-[10px] font-medium uppercase tracking-[0.17em] text-primary/80 sm:text-[11px]">
        {eyebrow}
      </p>
      <h2
        id={id}
        className="mt-3 text-[clamp(30px,4vw,46px)] font-semibold leading-[1.08] tracking-[-0.055em] text-foreground max-[600px]:text-[30px]"
      >
        {title}
      </h2>
      {description && (
        <p className="mt-3 max-w-[560px] text-sm leading-6 text-secondary-foreground sm:text-[15px] sm:leading-7">
          {description}
        </p>
      )}
    </div>
  );
}
