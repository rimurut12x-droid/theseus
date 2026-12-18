// Pull breaking-change notes for a version range out of a changelog or releases page.
const VERSION_RE = /\bv?(\d+)\.(\d+)(?:\.(\d+))?\b/;
const MAX = 12;

type V = [number, number, number];

function parse(v: string): V | null {
  const m = VERSION_RE.exec(v);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)] : null;
}

function cmp(a: V, b: V): number {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

function clean(line: string): string {
  return line
    .replace(/^\s*(?:[-*+]|\d+\.)\s+/, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\(\s+/g, "(")
    .trim();
}

type Section = { major: boolean; breaking: string[]; flagged: string[]; all: string[] };

/**
 * Keep notes for versions above `from` and up to `to`. Per version section: lines under a "breaking" heading,
 * else lines starting with BREAKING or ⚠, else (for a new major release with neither) every note in it.
 */
export function breakingLines(markdown: string, from: string, to: string): string[] {
  const lo = parse(from);
  const hi = parse(to);
  if (!lo || !hi) return [];
  const sections: Section[] = [];
  let cur: Section | null = null;
  let inBreaking = false;
  for (const raw of markdown.split("\n")) {
    const heading = /^(#{1,6})\s+(.*)$/.exec(raw);
    if (heading) {
      const ver = parse(heading[2]);
      if (ver) {
        inBreaking = false;
        cur = cmp(ver, lo) > 0 && cmp(ver, hi) <= 0
          ? { major: ver[1] === 0 && ver[2] === 0 && ver[0] > lo[0], breaking: [], flagged: [], all: [] }
          : null;
        if (cur) sections.push(cur);
        continue;
      }
      // Other headings (page chrome, "Features") never end a version section; only the next version heading does.
      inBreaking = /breaking/i.test(heading[2]);
      continue;
    }
    if (!cur) continue;
    const line = clean(raw);
    if (!line || !/^\s*(?:[-*+]|\d+\.)\s+/.test(raw) && !/^(BREAKING|⚠)/.test(line) && !inBreaking) continue;
    cur.all.push(line);
    if (inBreaking) cur.breaking.push(line);
    else if (/^(BREAKING|⚠)/.test(line)) cur.flagged.push(line);
  }
  const out: string[] = [];
  for (const s of sections) {
    const pick = s.breaking.length ? s.breaking : s.flagged.length ? s.flagged : s.major ? s.all : [];
    out.push(...pick);
  }
  return out.slice(0, MAX);
}
