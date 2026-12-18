export const HERO = "Replace every plank. Prove it still sails.";
export const HERO_SUB =
  "Dependabot opened 40 PRs. Theseus rehearses each upgrade in its own clean sandbox and tells you which ones break your build.";
export const CTA = "Rehearse a repo";
export const YELLOW_LEGEND = "Tests pass, but nothing in your source imports this package. Not proven safe.";
export const VERDICT_LABEL = {
  green: "Safe to merge",
  red: "Breaks your build",
  yellow: "Not proven",
  grey: "Infrastructure error",
  pending: "Rehearsing",
} as const;
export const STATUS_LABEL: Record<string, string> = {
  queued: "Queued",
  baseline: "Running the baseline",
  rehearsing: "Rehearsing upgrades",
  done: "Done",
  baseline_red: "Baseline is red",
  rejected: "Not supported",
  failed: "Stopped",
};
