import type { Doc, Id } from "../../convex/_generated/dataModel";
import { VERDICT_LABEL, YELLOW_LEGEND } from "../lib/copy";

type Job = Doc<"jobs">;
export const verdictKey = (j: Job) => (j.state === "done" && j.verdict ? j.verdict : "pending");

export function Matrix({ jobs, selected, onSelect }: { jobs: Job[]; selected?: Id<"jobs">; onSelect: (id: Id<"jobs">) => void }) {
  const counts = { green: 0, red: 0, yellow: 0, grey: 0, pending: 0 };
  for (const j of jobs) counts[verdictKey(j)]++;
  return (
    <div>
      <div className="tally">
        {(["red", "green", "yellow", "grey", "pending"] as const).map((k) =>
          counts[k] ? (
            <span key={k} className={`tally-item v-${k}`}>
              <i className="dot" /> {counts[k]} {VERDICT_LABEL[k].toLowerCase()}
            </span>
          ) : null,
        )}
      </div>
      <ul className="matrix">
        {jobs.map((j) => {
          const k = verdictKey(j);
          return (
            <li key={j._id}>
              <button
                className={`cell v-${k}${selected === j._id ? " is-selected" : ""}`}
                onClick={() => onSelect(j._id)}
                aria-label={`${j.pkg}: ${VERDICT_LABEL[k]}`}
              >
                <span className="cell-top">
                  <span className="cell-pkg">{j.pkg}</span>
                  {j.major && <span className="badge">major</span>}
                </span>
                <span className="cell-ver">
                  {j.current} <span className="arrow">to</span> {j.targetVersion ?? j.latest}
                </span>
                <span className="cell-verdict">
                  <i className="dot" /> {VERDICT_LABEL[k]}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <dl className="legend">
        <div><dt className="v-green"><i className="dot" /> Green</dt><dd>Install, build, typecheck and tests all pass with only this package upgraded.</dd></div>
        <div><dt className="v-red"><i className="dot" /> Red</dt><dd>A stage fails with only this package upgraded.</dd></div>
        <div><dt className="v-yellow"><i className="dot" /> Yellow</dt><dd>{YELLOW_LEGEND}</dd></div>
        <div><dt className="v-grey"><i className="dot" /> Grey</dt><dd>The sandbox timed out or failed. Never counted as safe.</dd></div>
      </dl>
    </div>
  );
}
