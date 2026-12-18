// Usage: npx tsx --env-file=.env.local scripts/smoke-sandbox.ts
import { closeBox, exec, openBox } from "../convex/sandbox";

const box = await openBox();
console.log("sandbox", box.id);
try {
  for (const cmd of [
    "node -v && npm -v && (corepack --version || echo no-corepack) && git --version",
    "git clone --depth 1 https://github.com/sindresorhus/slugify /home/daytona/repo",
  ]) {
    const r = await exec(box, cmd, { timeoutSec: 120 });
    console.log(`$ ${cmd}\nexit ${r.exitCode}${r.timedOut ? " (timeout)" : ""}\n${r.output.slice(-600)}`);
  }
  const t = await exec(box, "npm install --no-audit --no-fund && npm test", { cwd: "/home/daytona/repo", timeoutSec: 300 });
  console.log(`npm test exit ${t.exitCode}${t.timedOut ? " (timeout)" : ""}\n${t.output.slice(-1200)}`);
} finally {
  await closeBox(box);
  console.log("closed");
}
