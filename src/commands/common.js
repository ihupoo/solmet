import path from "node:path";
import { readConfig, requireProjectRoot } from "../lib/config.js";
import { findTask, refreshTaskState } from "../lib/task.js";

const BOOLEAN = new Set([
  "json",
  "force",
  "help",
  "deep",
  "init",
  "skeleton",
  "baseline",
  "all",
  "allow-pre-existing",
]);

export function parseArgs(args) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (!arg.startsWith("--")) {
      positional.push(arg);
      continue;
    }
    const body = arg.slice(2);
    const eq = body.indexOf("=");
    if (eq >= 0) {
      flags[body.slice(0, eq)] = body.slice(eq + 1);
      continue;
    }
    if (BOOLEAN.has(body)) {
      flags[body] = true;
      continue;
    }
    const next = args[i + 1];
    if (next !== undefined && !next.startsWith("--")) {
      flags[body] = next;
      i += 1;
    } else {
      flags[body] = true;
    }
  }
  return { positional, flags };
}

export function projectRoot(flags) {
  return flags.root ? path.resolve(process.cwd(), flags.root) : requireProjectRoot(process.cwd());
}

export function loadTask(flags) {
  const root = projectRoot(flags);
  const config = readConfig(root);
  const task = findTask(root, flags.task || "");
  refreshTaskState(task);
  return { root, config, task };
}

export function printJson(value) {
  process.stdout.write(JSON.stringify(value, null, 2) + "\n");
}

export function fail(message) {
  throw new Error(message);
}
