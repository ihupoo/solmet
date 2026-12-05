import fs from "node:fs";
import path from "node:path";
import { readJson } from "./fsx.js";

export function detectPackageManager(root) {
  if (fs.existsSync(path.join(root, "pnpm-lock.yaml"))) return "pnpm";
  if (fs.existsSync(path.join(root, "yarn.lock"))) return "yarn";
  if (fs.existsSync(path.join(root, "bun.lockb"))) return "bun";
  if (fs.existsSync(path.join(root, "package-lock.json"))) return "npm";
  return fs.existsSync(path.join(root, "package.json")) ? "npm" : "";
}

export function detectVcsInfo(root) {
  let current = path.resolve(root);
  while (true) {
    if (fs.existsSync(path.join(current, ".git"))) return { vcs: "git", root: current };
    if (fs.existsSync(path.join(current, ".svn"))) return { vcs: "svn", root: current };
    const parent = path.dirname(current);
    if (parent === current) return { vcs: "none", root: "" };
    current = parent;
  }
}

export function detectVcs(root) {
  return detectVcsInfo(root).vcs;
}

export function detectCommands(root, packageManager) {
  const pkg = readJson(path.join(root, "package.json"), {});
  const scripts = pkg.scripts || {};
  const run = (name) => (packageManager ? `${packageManager} run ${name}` : "");
  return {
    build: scripts.build ? run("build") : "",
    typecheck: scripts.typecheck ? run("typecheck") : "",
    lint: scripts.lint ? run("lint") : "",
    test: scripts.test ? run("test") : "",
  };
}

export function detectAgent(explicit = "") {
  if (explicit) return explicit;
  if (process.env.QODER_AGENT) return "qoder";
  if (process.env.CLAUDE_CODE) return "claude";
  return "qoder";
}

export function detectProject(root, options = {}) {
  const packageManager = detectPackageManager(root);
  const vcsInfo = detectVcsInfo(root);
  return {
    root,
    packageManager,
    commands: detectCommands(root, packageManager),
    vcs: vcsInfo.vcs,
    vcsRoot: vcsInfo.root,
    agent: detectAgent(options.agent),
  };
}
