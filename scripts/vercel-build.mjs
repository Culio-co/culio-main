import { spawnSync } from "node:child_process";
const production = process.env.VERCEL_ENV === "production";
if (production && !process.env.CONVEX_DEPLOY_KEY) {
  console.error("Missing production CONVEX_DEPLOY_KEY. Configure it in Vercel Production.");
  process.exit(1);
}
const args = production
  ? ["exec", "--", "convex", "deploy", "--cmd-url-env-var-name", "NEXT_PUBLIC_CONVEX_URL", "--cmd", "npm run build"]
  : ["run", "build"];
const result = spawnSync(process.platform === "win32" ? "npm.cmd" : "npm", args, { stdio: "inherit", env: process.env, shell: process.platform === "win32" });
if (result.error) console.error(result.error.message);
process.exit(result.status ?? 1);
