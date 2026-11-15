import { spawnSync } from "node:child_process";

if (process.env.CI !== "true" || process.env.GITHUB_ACTIONS !== "true") {
  console.error("Direct production migrations are disabled. Use the protected GitHub Actions production workflow.");
  process.exit(1);
}

const result = spawnSync("npx", ["wrangler", "d1", "migrations", "apply", "tahsilat-db", "--remote"], {
  stdio: "inherit",
  shell: process.platform === "win32",
});
process.exit(result.status ?? 1);
