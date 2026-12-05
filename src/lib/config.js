import path from "node:path";
import { SOLMET_DIR } from "./paths.js";
import { readJson, writeJson, nowIso } from "./fsx.js";

export function stateDir(root) {
  return path.join(root, SOLMET_DIR);
}

export function configFile(root) {
  return path.join(stateDir(root), "config.json");
}

export function findProjectRoot(start = process.cwd()) {
  let current = path.resolve(start);
  while (true) {
    if (readJson(configFile(current), null)) return current;
    const parent = path.dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

export function requireProjectRoot(start = process.cwd()) {
  const root = findProjectRoot(start);
  if (!root) {
    throw new Error("未找到 solmet 项目；请先运行 solmet init");
  }
  return root;
}

export function readConfig(root) {
  const value = readJson(configFile(root), null);
  if (!value) throw new Error("缺少 .solmet/config.json；请先运行 solmet init");
  return value;
}

export function writeConfig(root, config) {
  writeJson(configFile(root), { ...config, updated_at: nowIso() });
}

export function defaultConfig(root, detected) {
  const now = nowIso();
  return {
    schema: 1,
    product: "solmet",
    project_root: root,
    agent: detected.agent,
    vcs: detected.vcs,
    vcs_root: detected.vcsRoot || "",
    package_manager: detected.packageManager,
    commands: detected.commands,
    created_at: now,
    updated_at: now,
  };
}
