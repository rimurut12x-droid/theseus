import type { PM } from "./pm";

export type Outdated = { name: string; current: string; latest: string; major: boolean };

const majorOf = (v: string) => Number(v.replace(/^[^\d]*/, "").split(".")[0]);

function make(name: string, current?: string, latest?: string): Outdated | null {
  if (!current || !latest || current === latest) return null;
  return { name, current, latest, major: majorOf(latest) > majorOf(current) };
}

export function parseOutdated(pm: PM, stdout: string): Outdated[] {
  const text = stdout.trim();
  if (!text) return [];
  const out: (Outdated | null)[] = [];
  if (pm === "yarn") {
    for (const line of text.split("\n")) {
      let row: { type?: string; data?: { head?: string[]; body?: string[][] } };
      try { row = JSON.parse(line); } catch { continue; }
      if (row.type !== "table" || !row.data?.body) continue;
      for (const [name, current, , latest] of row.data.body) out.push(make(name, current, latest));
    }
  } else {
    let obj: Record<string, { current?: string; latest?: string }>;
    try { obj = JSON.parse(text); } catch { return []; }
    for (const [name, v] of Object.entries(obj)) out.push(make(name, v?.current, v?.latest));
  }
  return out.filter((o): o is Outdated => o !== null);
}

export function selectTargets(list: Outdated[], max = 15): Outdated[] {
  return [...list]
    .sort((a, b) => Number(b.major) - Number(a.major) || a.name.localeCompare(b.name))
    .slice(0, max);
}
