import { useState } from "react";
import type { Id } from "../convex/_generated/dataModel";
import { Backtest } from "./components/Backtest";
import { Demo } from "./components/Demo";
import { Hero } from "./components/Hero";
import { Honesty } from "./components/Honesty";
import { LiveForm } from "./components/LiveForm";
import { Partners } from "./components/Partners";

export default function App() {
  const [liveRunId, setLiveRunId] = useState<Id<"runs">>();
  return (
    <>
      <Hero />
      <main>
        <Demo liveRunId={liveRunId} />
        <LiveForm onStarted={setLiveRunId} />
        <Backtest />
        <Partners />
        <Honesty />
      </main>
      <footer className="footer">
        <span>Theseus · MIT · built by 0xmaxzz for Build Break</span>
        <a href="https://github.com/rimurut12x-droid/theseus">Source on GitHub</a>
      </footer>
    </>
  );
}
