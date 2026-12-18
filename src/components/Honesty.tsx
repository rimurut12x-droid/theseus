import { YELLOW_LEGEND } from "../lib/copy";

export function Honesty() {
  return (
    <section className="section" id="honesty">
      <div className="section-head">
        <p className="eyebrow">Limits</p>
        <h2>What Theseus does not claim</h2>
      </div>
      <ul className="limits">
        <li><strong>Yellow is not green.</strong> {YELLOW_LEGEND}</li>
        <li><strong>Your tests are the judge.</strong> A green result is only as strong as the test suite that ran. Weak tests make weak greens.</li>
        <li><strong>Direct dependencies only.</strong> Each package is upgraded alone. Transitive dependencies and combined upgrades are not rehearsed.</li>
        <li><strong>Red baselines stop the run.</strong> If your tests fail before any upgrade, Theseus says so and does not guess.</li>
        <li><strong>Flaky history is left out.</strong> Backtest PRs that failed only on lint, were superseded, or were closed without a clear reason are not scored.</li>
      </ul>
    </section>
  );
}
