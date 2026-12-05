import fs from "node:fs";
import path from "node:path";
import { defaultConfig, configFile, writeConfig } from "../lib/config.js";
import { detectProject } from "../lib/detect.js";
import { ensureDir, readJson, relative } from "../lib/fsx.js";
import { buildAgentsBlock, upsertAgentsBlock } from "../lib/agents.js";
import { shouldInstallRouter, writeRouterSkill } from "../lib/router.js";
import { writeIndex } from "../lib/memory.js";
import { parseArgs, printJson } from "./common.js";

const VCS_VALUES = ["git", "svn", "none"];

export function runInit(args) {
  const { flags } = parseArgs(args);
  const root = path.resolve(process.cwd(), flags.root || ".");
  if (!fs.existsSync(root)) throw new Error(`项目根不存在：${root}`);
  const explicitVcs = flags.vcs ? String(flags.vcs).toLowerCase() : "";
  if (explicitVcs && !VCS_VALUES.includes(explicitVcs)) {
    throw new Error(`--vcs 只支持 git、svn、none：${flags.vcs}`);
  }
  const detected = detectProject(root, { agent: flags.agent || "" });
  const existing = readJson(configFile(root), null);
  let config;
  if (existing && !flags.force) {
    const mergedCommands = {};
    for (const key of new Set([...Object.keys(detected.commands), ...Object.keys(existing.commands || {})])) {
      mergedCommands[key] = (existing.commands || {})[key] || detected.commands[key] || "";
    }
    const vcs = explicitVcs || (existing.vcs && existing.vcs !== "none" ? existing.vcs : detected.vcs);
    config = {
      ...existing,
      agent: flags.agent || existing.agent || detected.agent,
      vcs,
      vcs_root: vcs === "none" ? "" : (vcs === detected.vcs ? detected.vcsRoot : existing.vcs_root || ""),
      package_manager: existing.package_manager || detected.packageManager,
      commands: mergedCommands,
    };
  } else {
    config = defaultConfig(root, detected);
    if (explicitVcs) {
      config.vcs = explicitVcs;
      config.vcs_root = explicitVcs === detected.vcs ? detected.vcsRoot : "";
    }
  }

  const statePath = path.join(root, ".solmet");
  for (const dir of ["spec", "research", "journal", "tasks/active", "tasks/archive"]) {
    ensureDir(path.join(statePath, dir));
  }
  writeConfig(root, config);
  upsertAgentsBlock(root, buildAgentsBlock(config, root));
  const router = shouldInstallRouter(config) ? writeRouterSkill(root) : "";
  const index = writeIndex(root);

  const summary = {
    ok: true,
    root,
    config: configFile(root),
    index,
    router: router ? relative(root, router) : "",
    agent: config.agent,
    vcs: config.vcs,
    vcs_root: config.vcs_root || "",
    package_manager: config.package_manager,
    commands: config.commands,
    warnings: [
      !config.package_manager && "未检测到 package.json；build/check 命令需要手动配置。",
      !Object.values(config.commands || {}).some(Boolean) && "未检测到检查命令；请编辑 .solmet/config.json。",
      (!config.vcs || config.vcs === "none") && "未检测到 git/svn；不影响使用，只是基线不记录 VCS 溯源。",
    ].filter(Boolean),
  };
  if (flags.json) {
    printJson(summary);
    return 0;
  }
  console.log(`solmet 已初始化：${root}`);
  console.log(`agent: ${config.agent} · vcs: ${config.vcs}${config.vcs_root && config.vcs_root !== root ? ` (${config.vcs_root})` : ""} · package manager: ${config.package_manager || "-"}`);
  console.log("commands:");
  for (const [name, command] of Object.entries(config.commands || {})) {
    if (command) console.log(`  ${name}: ${command}`);
  }
  if (router) console.log(`router: ${relative(root, router)}`);
  else console.log(`router: 跳过（agent=${config.agent}；当前只生成 Qoder 路由技能）`);
  for (const warning of summary.warnings) console.log(`[WARN] ${warning}`);
  console.log('下一步：solmet start "你的任务"');
  return 0;
}
