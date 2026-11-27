#!/usr/bin/env node
// Regenerates convex/_generated/api.d.ts without contacting any Convex deployment.
//
// `npx convex codegen` needs a configured deployment: it calls `startPush` to analyse
// components before writing files. Adding modules to the root app only changes the
// module list in api.d.ts (dataModel.d.ts derives its types from schema.ts, and the
// other generated files are static), so this script rebuilds that list with the
// Convex CLI's entry-point rules (mirrored from convex/dist/esm/bundler/index.js,
// whose module graph cannot be imported outside the CLI bundle) and its own
// templates, keeps the existing
// `components` block, and formats with the same Prettier call.
//
// Usage: node scripts/convex-codegen-offline.mjs [--check]
// Run `npx convex codegen` against your own development deployment whenever a
// component (convex.config.ts) changes; this script cannot regenerate component APIs.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const root = process.cwd();
const require = createRequire(path.join(root, "package.json"));
const convexDist = path.dirname(require.resolve("convex/package.json"));
const load = file => import(pathToFileURL(path.join(convexDist, "dist/esm", file)).href);
const { importPath, moduleIdentifier } = await load("cli/codegen_templates/api.js");
const { apiComment, compareModulePaths, header } = await load("cli/codegen_templates/common.js");
const prettier = (await import(pathToFileURL(require.resolve("prettier")).href)).default;

const convexDir = path.join(root, "convex");
const destination = path.join(convexDir, "_generated", "api.d.ts");
const existing = fs.readFileSync(destination, "utf8");
const componentsStart = existing.indexOf("export declare const components:");
if (componentsStart === -1) throw new Error("api.d.ts has no components block to preserve.");

// Mirror of `entryPoints` in convex/dist/esm/bundler/index.js (convex 1.49).
const extensions = [".js", ".mjs", ".cjs", ".ts", ".tsx", ".mts", ".cts", ".jsx"];
function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const child = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (fs.existsSync(path.join(child, "convex.config.ts"))) continue; // nested component
      yield* walk(child);
    } else if (entry.isFile()) yield child;
  }
}
const modulePaths = [];
for (const file of walk(convexDir)) {
  const relPath = path.relative(convexDir, file);
  const base = path.basename(file);
  if (relPath.startsWith("_deps" + path.sep)) throw new Error(`${file} is inside the reserved _deps directory.`);
  if (!extensions.some(ext => relPath.endsWith(ext))) continue;
  if (relPath.startsWith("_generated" + path.sep) || base.startsWith(".") || base.startsWith("#")) continue;
  if (base === "schema.ts" || base === "schema.js") continue;
  if ((base.match(/\./g) || []).length > 1 || relPath.includes(" ")) continue;
  if ((file.endsWith(".ts") || file.endsWith(".tsx")) && !/^\s{0,100}(import|export)/m.test(fs.readFileSync(file, "utf8"))) continue;
  modulePaths.push(relPath);
}
modulePaths.sort(compareModulePaths);

const lines = [header("Generated `api` utility.")];
for (const modulePath of modulePaths) {
  lines.push(`import type * as ${moduleIdentifier(modulePath)} from "../${importPath(modulePath)}.js";`);
}
lines.push(`
    import type {
      ApiFromModules,
      FilterApi,
      FunctionReference,
    } from "convex/server";

    declare const fullApi: ApiFromModules<{
  `);
for (const modulePath of modulePaths) {
  lines.push(`  "${importPath(modulePath)}": typeof ${moduleIdentifier(modulePath)},`);
}
lines.push(`}>;`);
lines.push(`
    ${apiComment("api", "public")}
    export declare const api: FilterApi<typeof fullApi, FunctionReference<any, "public">>;
    ${apiComment("internal", "internal")}
    export declare const internal: FilterApi<typeof fullApi, FunctionReference<any, "internal">>;
  `);
lines.push(`\n  ${existing.slice(componentsStart)}`);

const formatted = await prettier.format(lines.join("\n"), { parser: "typescript", pluginSearchDirs: false });
if (process.argv.includes("--check")) {
  if (formatted !== existing) {
    console.error("convex/_generated/api.d.ts is out of date. Run node scripts/convex-codegen-offline.mjs");
    process.exit(1);
  }
  console.log("convex/_generated/api.d.ts is up to date.");
} else if (formatted !== existing) {
  fs.writeFileSync(destination, formatted);
  console.log(`Wrote convex/_generated/api.d.ts (${modulePaths.length} modules).`);
} else {
  console.log("convex/_generated/api.d.ts already up to date.");
}
