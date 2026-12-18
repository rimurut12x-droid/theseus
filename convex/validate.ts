type Pkg = { scripts?: Record<string, string>; workspaces?: unknown } | null | undefined;

export function validateRepoFiles(pkgJson: unknown, files: string[]): { ok: true } | { error: string } {
  const pkg = pkgJson as Pkg;
  if (!pkg || typeof pkg !== "object") return { error: "No package.json at the repository root." };
  if (pkg.workspaces || files.includes("pnpm-workspace.yaml") || files.includes("lerna.json")) {
    return { error: "Monorepos are not supported yet." };
  }
  const test = pkg.scripts?.test;
  if (!test || /no test specified/i.test(test)) return { error: "No test script in package.json." };
  return { ok: true };
}
