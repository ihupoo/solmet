import fs from "node:fs";
import path from "node:path";
import { SKILL_ROOT } from "../lib/paths.js";
import { parseArgs, printJson } from "./common.js";

export function runSkill(args) {
  const { positional, flags } = parseArgs(args);
  const name = positional[0];
  if (!name) throw new Error("用法：solmet skill <name>");
  const dirs = fs
    .readdirSync(SKILL_ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  if (!dirs.includes(name)) {
    throw new Error(`未知技能：${name}\n可用技能：${dirs.join(", ")}`);
  }
  const file = path.join(SKILL_ROOT, name, "SKILL.md");
  const text = fs.readFileSync(file, "utf8");
  if (flags.json) {
    printJson({ name, path: file, text });
    return 0;
  }
  process.stdout.write(text.endsWith("\n") ? text : `${text}\n`);
  return 0;
}
