#!/usr/bin/env node
// Reads tasks.yaml and creates one GitHub Issue per task, labelled
// agent:claude, which triggers .github/workflows/agent-implement.yml.
//
//   node scripts/dispatch-tasks.mjs                    # create missing issues
//   node scripts/dispatch-tasks.mjs --dry-run          # show what would be created
//   node scripts/dispatch-tasks.mjs --only <id> [...]  # dispatch just these ids
//
// Idempotent: each issue body carries an "<!-- task-id: <id> -->" marker, and
// tasks whose marker already exists are skipped. Safe to re-run after editing
// tasks.yaml.
//
// Requires the gh CLI, authenticated (`gh auth status`). No YAML dependency —
// the parser below handles exactly the subset of YAML that tasks.yaml uses.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LABEL = "agent:claude";
const DRY_RUN = process.argv.includes("--dry-run");

// --only <id> [<id> ...] — restrict dispatch to specific ids. Useful for a
// cautious first run, and for re-dispatching one task without touching the
// rest of the file.
const ONLY = (() => {
  const i = process.argv.indexOf("--only");
  if (i === -1) return null;
  const ids = process.argv.slice(i + 1).filter((a) => !a.startsWith("--"));
  if (!ids.length) throw new Error("--only requires at least one task id");
  return new Set(ids);
})();

function gh(args, { allowFail = false } = {}) {
  try {
    return execFileSync("gh", args, { cwd: ROOT, encoding: "utf8" }).trim();
  } catch (err) {
    if (allowFail) return null;
    throw new Error(`gh ${args.join(" ")} failed:\n${err.stderr || err.message}`);
  }
}

// Minimal parser for the shape tasks.yaml uses: a top-level sequence of
// mappings whose values are scalars, inline [a, b] lists, or `|` blocks.
// Deliberately not a general YAML implementation — it fails loudly on
// anything it does not recognise rather than guessing.
function parseTasks(text) {
  const lines = text.split(/\r?\n/);
  const tasks = [];
  let current = null;
  let blockKey = null;
  let blockIndent = 0;
  let blockLines = null;
  // Prettier and friends reflow a long `files: [a, b, c]` across several
  // lines. Accumulate until the closing bracket rather than failing on it.
  let flowKey = null;
  let flowParts = null;

  const flushBlock = () => {
    if (blockKey) {
      current[blockKey] = blockLines.join("\n").replace(/\s+$/, "");
      blockKey = null;
      blockLines = null;
    }
  };

  for (const raw of lines) {
    if (blockKey) {
      const indent = raw.match(/^\s*/)[0].length;
      if (raw.trim() === "") {
        blockLines.push("");
        continue;
      }
      if (indent >= blockIndent) {
        blockLines.push(raw.slice(blockIndent));
        continue;
      }
      flushBlock();
    }

    const line = raw.replace(/\s+$/, "");

    if (flowKey) {
      flowParts.push(line.trim());
      if (line.includes("]")) {
        assign(current, flowKey, flowParts.join(" "));
        flowKey = null;
        flowParts = null;
      }
      continue;
    }

    if (line.trim() === "" || line.trim().startsWith("#")) continue;

    const item = line.match(/^-\s+(\w+):\s*(.*)$/);
    if (item) {
      if (current) tasks.push(current);
      current = {};
      assign(current, item[1], item[2]);
      continue;
    }

    const field = line.match(/^\s+(\w+):\s*(.*)$/);
    if (field) {
      if (!current) throw new Error(`field before any task: ${line}`);
      if (field[2] === "|") {
        blockKey = field[1];
        blockLines = [];
        blockIndent = line.match(/^\s*/)[0].length + 2;
        continue;
      }
      // A flow sequence that a formatter has wrapped: opens here, closes later.
      if ((field[2] === "" || field[2].startsWith("[")) && !field[2].includes("]")) {
        flowKey = field[1];
        flowParts = field[2] ? [field[2]] : [];
        continue;
      }
      assign(current, field[1], field[2]);
      continue;
    }

    throw new Error(`tasks.yaml: cannot parse line: ${line}`);
  }

  flushBlock();
  if (current) tasks.push(current);
  return tasks;
}

function assign(obj, key, value) {
  const v = value.trim();
  if (v.startsWith("[") && v.endsWith("]")) {
    obj[key] = v
      .slice(1, -1)
      .split(",")
      .map((s) => s.trim().replace(/^["']|["']$/g, ""))
      .filter(Boolean);
  } else if (v === "true" || v === "false") {
    obj[key] = v === "true";
  } else {
    obj[key] = v.replace(/^["']|["']$/g, "");
  }
}

function existingTaskIds() {
  // Include closed issues: a completed task must not be re-dispatched.
  const json = gh([
    "issue", "list",
    "--state", "all",
    "--limit", "500",
    "--json", "number,body,title",
  ]);
  const issues = JSON.parse(json || "[]");
  const map = new Map();
  for (const issue of issues) {
    const m = (issue.body || "").match(/<!--\s*task-id:\s*([\w-]+)\s*-->/);
    if (m) map.set(m[1], issue.number);
  }
  return map;
}

function buildBody(task) {
  const parts = [task.detail.trim(), ""];
  if (task.files?.length) {
    parts.push(`**Scope:** \`${task.files.join("`, `")}\``, "");
  }
  parts.push(
    "---",
    "Dispatched from `tasks.yaml`. Base every PR on `agent-branch`, never `main`.",
    "See `CLAUDE.md` for the rules and the commands CI runs.",
    "",
    `<!-- task-id: ${task.id} -->`
  );
  return parts.join("\n");
}

function main() {
  const text = readFileSync(join(ROOT, "tasks.yaml"), "utf8");
  const tasks = parseTasks(text);

  for (const t of tasks) {
    for (const required of ["id", "title", "detail"]) {
      if (!t[required]) throw new Error(`task missing "${required}": ${JSON.stringify(t)}`);
    }
  }

  const ids = tasks.map((t) => t.id);
  const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (dupes.length) throw new Error(`duplicate task ids: ${[...new Set(dupes)].join(", ")}`);

  if (ONLY) {
    const unknown = [...ONLY].filter((id) => !ids.includes(id));
    if (unknown.length) throw new Error(`--only: no such task id: ${unknown.join(", ")}`);
  }

  const existing = existingTaskIds();
  let created = 0;
  let skipped = 0;
  let local = 0;

  for (const task of tasks) {
    if (ONLY && !ONLY.has(task.id)) continue;

    if (existing.has(task.id)) {
      console.log(`= ${task.id} — already dispatched as #${existing.get(task.id)}`);
      skipped += 1;
      continue;
    }

    if (task.needs_gateway) {
      console.log(`~ ${task.id} — needs_gateway, run via scripts/swarm-local.ps1`);
      local += 1;
      continue;
    }

    if (DRY_RUN) {
      console.log(`+ ${task.id} — would create: ${task.title}`);
      created += 1;
      continue;
    }

    const url = gh([
      "issue", "create",
      "--title", task.title,
      "--body", buildBody(task),
      "--label", LABEL,
    ]);
    console.log(`+ ${task.id} — ${url}`);
    created += 1;
  }

  console.log(
    `\n${DRY_RUN ? "[dry run] " : ""}${created} created, ${skipped} already dispatched, ${local} local-only`
  );

  if (created > 0 && !DRY_RUN) {
    console.log(
      "\nEach issue triggers .github/workflows/agent-implement.yml.\n" +
        "That only fires if agent-branch is the repository's DEFAULT branch — " +
        "GitHub runs `issues` workflows from the default branch only."
    );
  }
}

main();
