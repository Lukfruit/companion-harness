// Checks the harness and every app next to it that uses it (../<app> with companion-harness in
// its package.json): type-check, build, and the Rust core and app crates. Run after any core change.
import { execSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const harness = resolve(import.meta.dirname, "..");
const parent = resolve(harness, "..");
const apps = readdirSync(parent).map((d) => join(parent, d)).filter((d) => {
  const p = join(d, "package.json");
  return d !== harness && existsSync(p) && /"companion-harness"\s*:/.test(readFileSync(p, "utf8"));
});

const steps = [
  ["harness: types", "npm run check", harness],
  ["harness: rust", "cargo check --quiet", join(harness, "rust")],
  ...apps.flatMap((a) => {
    const name = a.slice(parent.length + 1);
    return [
      [`${name}: types`, "npm run check", a],
      [`${name}: build`, "npm run build", a],
      ...(existsSync(join(a, "src-tauri")) ? [[`${name}: rust`, "cargo check --quiet", join(a, "src-tauri")]] : []),
    ];
  }),
];

let failed = 0;
for (const [label, cmd, cwd] of steps) {
  try {
    execSync(cmd, { cwd, stdio: "pipe" });
    console.log(`ok    ${label}`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${label}\n${String(e.stdout ?? "").split("\n").filter((l) => /error|Error/.test(l)).slice(0, 10).join("\n")}${e.stderr ?? ""}`);
  }
}
console.log(failed ? `${failed} failed` : `all ${steps.length} passed (apps: ${apps.map((a) => a.slice(parent.length + 1)).join(", ")})`);
process.exit(failed ? 1 : 0);
