export type Stage = "install" | "build" | "typecheck" | "test";
export type StageResult = {
  stage: Stage;
  status: "pass" | "fail" | "skip" | "timeout" | "error";
  exitCode: number | null;
  ms: number;
};
export type Verdict = "green" | "red" | "yellow" | "grey";

export function verdictFor(stages: StageResult[], imported: boolean): Verdict {
  if (stages.some((s) => s.status === "timeout" || s.status === "error")) return "grey";
  if (stages.some((s) => s.status === "fail")) return "red";
  return imported ? "green" : "yellow";
}
