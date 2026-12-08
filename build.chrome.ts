import { cp, mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";

const rootDir = process.cwd();
const distDir = path.join(rootDir, "dist");
const extDir = path.join(rootDir, "ext", "chrome");
const appDir = path.join(extDir, "app");
const manifestPath = path.join(extDir, "manifest.json");

console.log("[build:chrome] Running web build (build.ts)...");
const buildResult = await Bun.$`bun run build.ts`.nothrow();
if (buildResult.exitCode !== 0) {
  throw new Error(`Web build failed with exit code ${buildResult.exitCode}`);
}

console.log("[build:chrome] Preparing ext/chrome/app/...");
await rm(appDir, { recursive: true, force: true });
await mkdir(appDir, { recursive: true });

const entries = await readdir(distDir, { withFileTypes: true });
for (const entry of entries) {
  if (entry.name.endsWith(".map")) continue;
  const srcPath = path.join(distDir, entry.name);
  const destPath = path.join(appDir, entry.name);
  await cp(srcPath, destPath, {
    recursive: true,
    filter: (src) => !src.endsWith(".map"),
  });
}

// Sanitize ext/chrome/app/index.html for Chrome Extension MV3 CSP
const indexHtmlPath = path.join(appDir, "index.html");
const rawHtml = await Bun.file(indexHtmlPath).text();

// Remove external http(s) scripts (e.g. GTM) and inline <script> blocks without src
const sanitizedHtml = rawHtml
  .replace(/<script\b[^>]*\bsrc\s*=\s*["']https?:\/\/[^"']*["'][^>]*>\s*<\/script>/gi, "")
  .replace(/<script\b(?![^>]*\bsrc\s*=)[^>]*>[\s\S]*?<\/script>/gi, "")
  .replace(/\n{3,}/g, "\n\n");

// Verify MV3 CSP compliance on resulting HTML
const remainingScripts = [...sanitizedHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
if (remainingScripts.length === 0) {
  throw new Error("CSP check failed: no <script> entry found in ext/chrome/app/index.html");
}
for (const match of remainingScripts) {
  const attrs = match[1] ?? "";
  const body = (match[2] ?? "").trim();
  const srcMatch = attrs.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
  if (!srcMatch?.[1]) {
    throw new Error("CSP check failed: inline <script> still present in ext/chrome/app/index.html");
  }
  if (/^https?:\/\//i.test(srcMatch[1])) {
    throw new Error(`CSP check failed: remote script still present: ${srcMatch[1]}`);
  }
  if (body.length > 0) {
    throw new Error("CSP check failed: script tag with src must not contain inline body");
  }
}

await Bun.write(indexHtmlPath, sanitizedHtml);

// Validate manifest.json and all referenced files on disk
const manifestText = await Bun.file(manifestPath).text();
const manifest = JSON.parse(manifestText) as {
  icons?: Record<string, string>;
  action?: { default_icon?: Record<string, string> };
  background?: { service_worker?: string };
  content_scripts?: Array<{ js?: string[]; css?: string[] }>;
};

const requiredRelPaths = new Set<string>(["app/index.html"]);
for (const iconPath of Object.values(manifest.icons ?? {})) {
  requiredRelPaths.add(iconPath);
}
for (const iconPath of Object.values(manifest.action?.default_icon ?? {})) {
  requiredRelPaths.add(iconPath);
}
if (manifest.background?.service_worker) {
  requiredRelPaths.add(manifest.background.service_worker);
}
for (const cs of manifest.content_scripts ?? []) {
  for (const jsPath of cs.js ?? []) requiredRelPaths.add(jsPath);
  for (const cssPath of cs.css ?? []) requiredRelPaths.add(cssPath);
}

for (const relPath of requiredRelPaths) {
  const fullPath = path.join(extDir, relPath);
  if (!(await Bun.file(fullPath).exists())) {
    throw new Error(`Manifest validation failed: missing referenced file ext/chrome/${relPath}`);
  }
}

console.log(`[build:chrome] Successfully built Chrome extension at ${path.relative(rootDir, extDir)}`);
