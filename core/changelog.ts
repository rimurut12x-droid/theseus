// Pull breaking-change notes for a version range out of a changelog or releases page.
const VERSION_RE = /\bv?(\d+)\.(\d+)\.(\d+)\b/;
const MAX = 12;

function parse(v: string): [number, number, number] | null {
  const m = VERSION_RE.exec(v);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function cmp(a: [number, number, number], b: [number, number, number]): number {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

function clean(line: string): string {
  return line.replace(/^\s*(?:[-*+]|\d+\.)\s+/, "").trim();
}

export function breakingLines(markdown: string, from: string, to: string): string[] {
  const lo = parse(from);
  const hi = parse(to);
  if (!lo || !hi) return [];
  const out: string[] = [];
  let inRange = false;
  let versionLevel = 0;
  let inBreaking = false;
  for (const raw of markdown.split("\n")) {
    const heading = /^(#{1,6})\s+(.*)$/.exec(raw);
    if (heading) {
      const level = heading[1].length;
      const ver = parse(heading[2]);
      if (ver && (versionLevel === 0 || level <= versionLevel)) {
        versionLevel = level;
        inRange = cmp(ver, lo) > 0 && cmp(ver, hi) <= 0;
        inBreaking = false;
        continue;
      }
      if (versionLevel && level <= versionLevel) {
        inRange = false;
        inBreaking = false;
        continue;
      }
      inBreaking = /breaking/i.test(heading[2]);
      continue;
    }
    if (!inRange) continue;
    const line = clean(raw);
    if (!line) continue;
    if (inBreaking || /^(BREAKING|⚠)/.test(line)) out.push(line);
    if (out.length >= MAX) break;
  }
  return out;
}
