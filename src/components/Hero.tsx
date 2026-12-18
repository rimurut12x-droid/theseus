import { CTA, HERO, HERO_SUB } from "../lib/copy";

export function Hero() {
  return (
    <header className="hero">
      <nav className="nav">
        <a className="wordmark" href="#top">
          <span className="mark" aria-hidden />
          Theseus
        </a>
        <div className="nav-links">
          <a href="#demo">Demo</a>
          <a href="#backtest">Backtest</a>
          <a href="https://github.com/rimurut12x-droid/theseus">GitHub</a>
        </div>
      </nav>
      <div className="hero-body" id="top">
        <h1>{HERO}</h1>
        <p className="lede">{HERO_SUB}</p>
        <div className="hero-actions">
          <a className="btn btn-primary" href="#live">{CTA}</a>
          <a className="btn btn-ghost" href="#backtest">See the backtest</a>
        </div>
      </div>
    </header>
  );
}
