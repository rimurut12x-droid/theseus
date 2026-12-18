export function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:\\])\/\/.*$/gm, "$1");
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

export function isImported(pkg: string, sources: { path: string; text: string }[]): boolean {
  const spec = `["'\`]${escape(pkg)}(?:/[^"'\`]*)?["'\`]`;
  const re = new RegExp(
    `(?:\\bfrom\\s*${spec})|(?:\\bimport\\s*${spec})|(?:\\brequire\\s*\\(\\s*${spec}\\s*\\))|(?:\\bimport\\s*\\(\\s*${spec}\\s*\\))`,
  );
  return sources.some((s) => re.test(stripComments(s.text)));
}
