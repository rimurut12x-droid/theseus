export type RepoRef = { owner: string; repo: string };

export function parseRepoUrl(input: string): RepoRef | { error: string } {
  const raw = input.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "");
  const [host, owner, repo] = raw.split("/");
  if (host?.toLowerCase() !== "github.com") return { error: "Only github.com repositories are supported." };
  const name = (repo ?? "").replace(/\.git$/i, "");
  const ok = /^[A-Za-z0-9_.-]+$/;
  if (!owner || !name || !ok.test(owner) || !ok.test(name)) {
    return { error: "Paste a repository URL like https://github.com/owner/repo." };
  }
  return { owner, repo: name };
}
