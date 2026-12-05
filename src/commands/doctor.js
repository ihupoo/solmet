import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { configFile, findProjectRoot, readConfig } from "../lib/config.js";
import { hasAgentsBlock } from "../lib/agents.js";
import { CATALOG_END, CATALOG_LIMIT, CATALOG_START, memoryTopics } from "../lib/catalog.js";
import { activeTasks } from "../lib/memory.js";
import { ROUTER_AGENT, ROUTER_FILE, ROUTER_SCHEMA, readRouterSchema, routerPath } from "../lib/router.js";
import { VERSION } from "../lib/version.js";
import { mapFile, parseMapMeta } from "../lib/map.js";
import { detectVcsInfo } from "../lib/detect.js";
import { readJson, readText, relative } from "../lib/fsx.js";
import { SKILL_ROOT } from "../lib/paths.js";
import { parseArgs, printJson } from "./common.js";
import { levelBi } from "../lib/labels.js";
import { writeBaseline } from "../lib/check.js";
import { findTask } from "../lib/task.js";

function checkNode() {
  const [major, minor] = process.versions.node.split(".").map(Number);
  return major > 18 || (major === 18 && minor >= 17)
    ? { level: "PASS", message: `Node ${process.versions.node}` }
    : { level: "FAIL", message: `Node ${process.versions.node}，需要 >=18.17` };
}

function checkCommand(command) {
  if (!command) return { level: "WARN", message: "未配置命令" };
  const result = spawnSync(command, {
    shell: true,
    encoding: "utf8",
    timeout: 15000,
    windowsHide: true,
  });
  return result.status === 0
    ? { level: "PASS", message: command }
    : { level: "FAIL", message: `${command}（exit ${result.status}）` };
}

function probeVcs(root, vcs) {
  const [command, args] = vcs === "git"
    ? ["git", ["rev-parse", "--show-toplevel"]]
    : ["svn", ["info", "--show-item", "wc-root"]];
  // SVN 不会从版本库外的普通子目录向上找工作副本，探测要落在实际工作副本根。
  const detected = detectVcsInfo(root);
  const cwd = vcs === "svn" && detected.vcs === "svn" ? detected.root : root;
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    timeout: 15000,
    windowsHide: true,
  });
  return result.status === 0 ? String(result.stdout || "").trim() : "";
}

function checkConfigured(root, command) {
  if (!command) return { level: "WARN", message: "未配置命令" };
  const match = command.match(/^(?:npm|pnpm|yarn|bun)(?:\s+run)?\s+([A-Za-z0-9:_-]+)/);
  if (!match) return { level: "PASS", message: `${command}（已配置，未执行）` };
  const scripts = readJson(path.join(root, "package.json"), {})?.scripts || {};
  return scripts[match[1]]
    ? { level: "PASS", message: `${command}（script 存在）` }
    : { level: "FAIL", message: `${command}（package.json 缺少 script）` };
}

export async function runDoctor(args) {
  const { flags } = parseArgs(args);
  const root = flags.root
    ? path.resolve(process.cwd(), flags.root)
    : findProjectRoot(process.cwd());
  const rows = [];
  rows.push(checkNode());
  rows.push({ level: "PASS", message: `CLI ${VERSION}` });
  if (!root) {
    rows.push({ level: "FAIL", message: "未找到 .solmet/config.json；先运行 solmet init" });
    return finish(rows, flags.json);
  }
  rows.push({ level: "PASS", message: `项目根：${root}` });
  let config;
  try {
    config = readConfig(root);
    rows.push({ level: "PASS", message: `.solmet/config.json` });
  } catch (error) {
    rows.push({ level: "FAIL", message: error.message });
    return finish(rows, flags.json);
  }

  for (const [name, command] of Object.entries(config.commands || {})) {
    if (command) rows.push(flags.deep ? checkCommand(command) : checkConfigured(root, command));
  }
  if (!Object.values(config.commands || {}).some(Boolean)) {
    rows.push({ level: "FAIL", message: "没有可执行的检查命令" });
  }

  if (config.vcs === "git" || config.vcs === "svn") {
    const vcsRoot = probeVcs(root, config.vcs);
    if (!vcsRoot) {
      rows.push({ level: "WARN", message: `配置为 ${config.vcs}，但当前目录不是 ${config.vcs} 工作副本（探测命令失败）` });
    } else if (config.vcs === "svn") {
      rows.push({ level: "PASS", message: `svn 工作区：${vcsRoot}（只读；solmet 不提交）` });
    } else {
      rows.push({ level: "PASS", message: `git 仓库：${vcsRoot}（只读；solmet 不提交）` });
    }
  } else {
    rows.push({ level: "WARN", message: "未检测到 git/svn；不影响使用，基线不记录 VCS 溯源" });
  }

  rows.push(hasAgentsBlock(root)
    ? { level: "PASS", message: "AGENTS.md 托管块" }
    : { level: "WARN", message: "AGENTS.md 缺少 solmet 托管块" });

  const agentsText = readText(path.join(root, "AGENTS.md"));
  const catalogStart = agentsText.indexOf(CATALOG_START);
  const catalogEnd = agentsText.indexOf(CATALOG_END, catalogStart);
  if (catalogStart >= 0 && catalogEnd > catalogStart) {
    const bytes = Buffer.byteLength(agentsText.slice(catalogStart, catalogEnd + CATALOG_END.length), "utf8");
    rows.push(bytes <= CATALOG_LIMIT
      ? { level: "PASS", message: `AGENTS 记忆目录：${bytes} B` }
      : { level: "WARN", message: `AGENTS 记忆目录 ${bytes} B 超过 ${CATALOG_LIMIT} B（重跑 solmet init 或精简摘要）` });
  } else if (hasAgentsBlock(root)) {
    rows.push({ level: "WARN", message: "AGENTS 记忆目录缺失（重跑 solmet init）" });
  }

  const largeTopics = memoryTopics(root, Number.MAX_SAFE_INTEGER)
    .map((topic) => ({ ...topic, bytes: Buffer.byteLength(readText(topic.file), "utf8") }))
    .filter((topic) => topic.bytes > 4096);
  if (largeTopics.length) {
    const names = largeTopics.slice(0, 3).map((topic) => relative(root, topic.file)).join(", ");
    rows.push({
      level: "WARN",
      message: `记忆主题超过 4KB：${names}${largeTopics.length > 3 ? ` 等 ${largeTopics.length} 个` : ""}；建议拆分或压缩`,
    });
  }

  if (config.agent === ROUTER_AGENT) {
    if (!fs.existsSync(routerPath(root))) {
      rows.push({ level: "WARN", message: `缺少 Qoder 路由技能：${ROUTER_FILE}（重跑 solmet init）` });
    } else {
      const version = readRouterSchema(root);
      if (!version) {
        rows.push({ level: "WARN", message: `Qoder 路由技能缺少版本标记：${ROUTER_FILE}（重跑 solmet init）` });
      } else if (version !== ROUTER_SCHEMA) {
        rows.push({ level: "WARN", message: `Qoder 路由技能模板 ${version} 与当前 ${ROUTER_SCHEMA} 不一致（重跑 solmet init）` });
      } else {
        rows.push({ level: "PASS", message: "Qoder 路由技能已生成" });
      }
    }
  } else {
    rows.push({ level: "PASS", message: `路由技能：agent=${config.agent}，使用 AGENTS.md` });
  }

  const skills = ["start", "grill", "spec", "implement", "check", "archive", "map"];
  const missingSkills = skills.filter((name) => !fs.existsSync(path.join(SKILL_ROOT, name, "SKILL.md")));
  rows.push(missingSkills.length
    ? { level: "FAIL", message: `包内缺少技能：${missingSkills.join(", ")}` }
    : { level: "PASS", message: "工作流技能随包提供（solmet skill <name>）" });

  const map = mapFile(root);
  if (fs.existsSync(map)) {
    const text = readText(map);
    const meta = parseMapMeta(text);
    rows.push(meta
      ? { level: "PASS", message: `项目地图：存在（${Buffer.byteLength(text, "utf8")} B，缓存）` }
      : { level: "WARN", message: "项目地图：元数据无法解析" });
  }

  const activeCount = activeTasks(root).length;
  rows.push({ level: "PASS", message: `进行中任务：${activeCount}` });
  try {
    const probe = path.join(root, ".solmet", ".doctor");
    fs.writeFileSync(probe, "ok", "utf8");
    fs.unlinkSync(probe);
    rows.push({ level: "PASS", message: ".solmet 可写" });
  } catch {
    rows.push({ level: "FAIL", message: ".solmet 不可写" });
  }
  if (flags.baseline) {
    const task = findTask(root);
    const configured = Object.entries(config.commands || {})
      .filter(([, command]) => String(command || "").trim())
      .map(([name]) => name);
    let names;
    if (flags.all) names = configured;
    else if (flags.only) names = [String(flags.only)];
    else names = configured.includes("build") ? ["build"] : configured.slice(0, 1);
    if (!names.length) throw new Error("没有可运行的基线命令（no baseline command）；请配置 commands");
    const { results, file } = writeBaseline(root, config, task, names);
    for (const result of results) {
      rows.push({
        level: result.exit_code === 0 ? "PASS" : "WARN",
        message: `基线（baseline）${result.name}：exit ${result.exit_code}（只记录，不阻塞）`,
      });
    }
    rows.push({ level: "PASS", message: `基线证据（baseline evidence）：${path.relative(root, file).replaceAll(path.sep, "/")}` });
  }
  rows.push({ level: "PASS", message: `配置：${configFile(root)}` });
  return finish(rows, flags.json);
}

function finish(rows, json) {
  const failed = rows.some((row) => row.level === "FAIL");
  if (json) {
    printJson({ ok: !failed, rows });
    return failed ? 1 : 0;
  }
  for (const row of rows) console.log(`[${levelBi(row.level)}] ${row.message}`);
  console.log(failed ? "诊断未通过（doctor failed）；按失败（FAIL）项修复。" : "诊断通过（doctor passed）。");
  return failed ? 1 : 0;
}
