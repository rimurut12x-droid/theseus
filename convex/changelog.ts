"use node";
// Firecrawl: fetch release notes for a red package and keep only the breaking lines.
import { v } from "convex/values";
import { breakingLines } from "../core/changelog";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { captureError } from "./telemetry";

function githubRepo(url: string | undefined): string | null {
  if (!url) return null;
  const m = /github\.com[/:]([^/]+)\/([^/#?]+?)(?:\.git)?(?:[/#?].*)?$/.exec(url);
  return m ? `${m[1]}/${m[2]}` : null;
}

async function scrape(url: string, key: string): Promise<string> {
  const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ url, formats: ["markdown"], onlyMainContent: true }),
  });
  if (!res.ok) throw new Error(`Firecrawl ${res.status}`);
  const body = (await res.json()) as { data?: { markdown?: string } };
  return body.data?.markdown ?? "";
}

export const fetchNotes = internalAction({
  args: { jobId: v.id("jobs") },
  handler: async (ctx, { jobId }) => {
    const job = await ctx.runQuery(internal.events.getJob, { jobId });
    if (!job) return;
    let lines: string[] = [];
    try {
      const meta = (await (await fetch(`https://registry.npmjs.org/${job.pkg.replace("/", "%2F")}`)).json()) as {
        repository?: { url?: string } | string;
      };
      const repo = githubRepo(typeof meta.repository === "string" ? meta.repository : meta.repository?.url);
      if (repo) {
        const to = job.targetVersion ?? job.latest;
        const key = process.env.FIRECRAWL_API_KEY;
        if (key) lines = breakingLines(await scrape(`https://github.com/${repo}/releases`, key), job.current, to);
        for (const file of ["CHANGELOG.md", "HISTORY.md", "History.md", "changelog.md"]) {
          if (lines.length) break;
          const raw = await fetch(`https://raw.githubusercontent.com/${repo}/HEAD/${file}`);
          if (raw.ok) lines = breakingLines(await raw.text(), job.current, to);
        }
      }
    } catch (e) {
      await captureError(e);
      lines = [];
    }
    await ctx.runMutation(internal.events.setChangelog, { jobId, changelog: lines });
  },
});
