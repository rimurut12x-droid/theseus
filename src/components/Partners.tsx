const PARTNERS = [
  ["Convex", "Holds every run, package and log line, pushes them to this page in real time, fans out one job per package with the scheduler, re-rehearses the preset repos daily with a cron, and hosts this site."],
  ["Daytona", "Gives each upgrade its own clean, throwaway sandbox: one for the baseline, one per package. Without it there is no product."],
  ["Firecrawl", "Reads the release notes of every red package and pulls out the breaking-change lines."],
  ["Sentry", "Traces every run and stage, and records infrastructure errors, with the Sentry event ID shown next to grey results they cause."],
] as const;

export function Partners() {
  return (
    <section className="section" id="partners">
      <div className="section-head">
        <p className="eyebrow">Built with</p>
        <h2>Load-bearing partners</h2>
      </div>
      <ul className="partners">
        {PARTNERS.map(([name, role]) => (
          <li key={name}><strong>{name}</strong><span>{role}</span></li>
        ))}
      </ul>
    </section>
  );
}
