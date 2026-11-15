import { spawnSync } from "node:child_process";

const inGitHubActions = process.env.CI === "true" && process.env.GITHUB_ACTIONS === "true";
const execute = process.argv.includes("--execute");

if (!inGitHubActions || !execute) {
  console.error("Direct production deployment is disabled. Use the protected GitHub Actions production workflow.");
  process.exit(1);
}

if (!process.env.DEPLOYMENT_GIT_SHA) {
  console.error("DEPLOYMENT_GIT_SHA is required for every production deployment.");
  process.exit(1);
}

const result = spawnSync("npx", ["wrangler", "deploy", "--var", `ENVIRONMENT:production`, "--var", `DEPLOYMENT_GIT_SHA:${process.env.DEPLOYMENT_GIT_SHA}`], {
  stdio: "inherit",
  shell: process.platform === "win32",
});
process.exit(result.status ?? 1);
