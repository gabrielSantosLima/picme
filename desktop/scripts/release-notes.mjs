#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const from = process.argv[2] || "";
const to = process.argv[3] || "HEAD";
const range = from ? `${from}..${to}` : to;

const raw = execFileSync(
  "git",
  ["log", range, "--pretty=format:%H|%s", "--no-merges", "--", ":(top)desktop"],
  { encoding: "utf8" },
).trim();

const groups = new Map([
  ["feat", "Features"],
  ["fix", "Bug Fixes"],
  ["docs", "Documentation"],
  ["refactor", "Refactors"],
  ["chore", "Chores"],
  ["style", "Styles"],
]);

const lines = raw ? raw.split("\n").filter(Boolean) : [];
const buckets = new Map([...groups.values()].map((title) => [title, []]));

for (const line of lines) {
  const separator = line.indexOf("|");
  if (separator === -1) continue;
  const hash = line.slice(0, separator);
  const subject = line.slice(separator + 1);
  const match = subject.match(/^(\w+)(?:\(.+\))?!?:\s*(.+)$/);
  const type = match ? match[1] : "chore";
  const message = match ? match[2] : subject;
  const title = groups.get(type) ?? "Chores";
  buckets.get(title).push(`${message} ([${hash.slice(0, 7)}](https://github.com/gabrielSantosLima/picme/commit/${hash}))`);
}

let output = "";
for (const [title, items] of buckets) {
  if (!items.length) continue;
  output += `### ${title}\n`;
  for (const item of items) output += `- ${item}\n`;
  output += "\n";
}

if (!output) output = "No changes.\n";

writeFileSync("NOTES.md", output);
console.log(output);
