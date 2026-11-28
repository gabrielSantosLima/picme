#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

const executable = process.platform === "win32" ? "electron.exe" : "electron";
const target = join("node_modules", "electron", "dist", executable);
const installer = join("node_modules", "electron", "install.js");

if (existsSync(target)) process.exit(0);

if (!existsSync(installer)) {
  console.warn("Electron is not installed yet; skipping binary check.");
  process.exit(0);
}

console.log("Electron binary missing; downloading...");
execFileSync(process.execPath, [installer], { stdio: "inherit" });
