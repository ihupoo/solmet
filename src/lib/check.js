import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ensureDir, nowIso, readText, stamp, writeJson, writeText } from "./fsx.js";
import { sha256Text, writeTask } from "./task.js";
import { shortTitle } from "./title.js";
import { checkBi, classificationBi } from "./labels.js";

const ORDER = ["build", "typecheck", "lint", "test"];

function tail(text, limit = 4000) {
  const value = String(text || "").trim();
  return value.length > limit ? `...${value.slice(-limit)}` : value;
}

export function runOne(name, command, cwd) {
  const startedAt = nowIso();
  const result = spawnSync(command, {
    cwd,
    shell: true,
    encoding: "utf8",
    timeout: 10 * 60 * 1000,
    maxBuffer: 20 * 1024 * 1024,
    windowsHide: true,
  });
  const exitCode = result.error
    ? result.error.code === "ETIMEDOUT" ? 124 : 1
    : result.status ?? 1;
  return {
    name,
    command,
    started_at: startedAt,
    finished_at: nowIso(),
    exit_code: exitCode,
    stdout_tail: tail(result.stdout),
    stderr_tail: tail(result.stderr),
  };
}

export function runChecks(root, config, taskDir, options = {}) {
  const commands = config.commands || {};
  const selected = Array.isArray(options.names) && options.names.length
    ? options.names.filter((name) => String(commands[name] || "").trim())
    : ORDER.filter((name) => String(commands[name] || "").trim());
  if (selected.length === 0) {
    throw new Error("没有配置检查命令；请编辑 .solmet/config.json 的 commands");
  }
  const evidenceDir = path.join(taskDir, "evidence");
  ensureDir(evidenceDir);
  const results = [];
  for (const name of selected) {
    const result = runOne(name, commands[name], root);
    const log = path.join(evidenceDir, `${stamp()}-${name}.log`);
    writeText(
      log,
      [
        `command: ${result.command}`,
        `exit_code: ${result.exit_code}`,
        `started_at: ${result.started_at}`,
        `finished_at: ${result.finished_at}`,
        "",
        "--- stdout ---",
        result.stdout_tail,
        "",
        "--- stderr ---",
        result.stderr_tail,
        "",
      ].join("\n")
    );
    results.push({ ...result, log });
    if (result.exit_code !== 0 && options.stopOnFailure !== false) break;
  }
  return results;
}

function vcsCommand(root, config, args) {
  const cwd = config.vcs_root || root;
  const command = config.vcs === "git" ? "git" : config.vcs === "svn" ? "svn" : "";
  if (!command) return null;
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    timeout: 15000,
    windowsHide: true,
  });
  return result.status === 0 ? result : null;
}

export function changedFiles(root, config) {
  const result = config.vcs === "git"
    ? vcsCommand(root, config, ["status", "--porcelain"])
    : vcsCommand(root, config, ["status"]);
  if (!result) return [];
  return String(result.stdout || "")
    .split(/\r?\n/)
    .map((line) => line.replace(/^..\s*/, "").trim())
    .filter(Boolean)
    .map((line) => line.replace(/^.* -> /, "").replaceAll("\\", "/"));
}

function vcsRevision(root, config) {
  const result = config.vcs === "git"
    ? vcsCommand(root, config, ["rev-parse", "HEAD"])
    : vcsCommand(root, config, ["info", "--show-item", "revision"]);
  return result ? String(result.stdout || "").trim() : "";
}

function vcsDirty(root, config) {
  const result = config.vcs === "git"
    ? vcsCommand(root, config, ["status", "--porcelain"])
    : vcsCommand(root, config, ["status"]);
  return result ? Boolean(String(result.stdout || "").trim()) : null;
}

export function collectProvenance(root, config) {
  return {
    node: process.version,
    os: `${process.platform} ${process.arch}`,
    package_manager: config.package_manager || "",
    config_sha256: sha256Text(JSON.stringify(config)),
    vcs: config.vcs || "",
    vcs_revision: vcsRevision(root, config),
    vcs_dirty: vcsDirty(root, config),
    changed_files: changedFiles(root, config),
    at: nowIso(),
  };
}

function errorSignature(result) {
  const text = `${result.stderr_tail || ""}\n${result.stdout_tail || ""}`;
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /error|Error|ERROR|失败/.test(line))
    .slice(0, 4);
  return lines.join("\n")
    .replace(/Worker \d+/g, "Worker N")
    .replace(/0x[0-9a-f]+/gi, "0xADDR")
    .trim();
}

function errorFiles(result) {
  const text = `${result.stderr_tail || ""}\n${result.stdout_tail || ""}`;
  const files = new Set();
  const matches = text.matchAll(/(?:error\s+in\s+|at\s+)([^\s:()]+\.(?:ts|tsx|js|jsx|vue|scss|css))/gi);
  for (const match of matches) {
    files.add(match[1].replace(/^\.\//, "").replaceAll("\\", "/"));
  }
  return [...files];
}

export function classifyCheck(result, baseline, provenance = {}) {
  if (result.exit_code === 0) return "pass";
  const baselineCommand = baseline?.commands?.find((item) => item.name === result.name);
  if (baselineCommand && baselineCommand.exit_code !== 0) {
    if (baselineCommand.signature && baselineCommand.signature === errorSignature(result)) {
      return "pre-existing";
    }
    if (baselineCommand.command === result.command && baselineCommand.exit_code === result.exit_code && baselineCommand.signature) {
      return "pre-existing";
    }
  }
  const files = errorFiles(result);
  const changed = provenance.changed_files || [];
  if (files.length && changed.length) {
    const touchesChanged = files.some((file) => changed.some((item) => item.endsWith(file) || file.endsWith(item)));
    if (!touchesChanged) return "unrelated";
    return "new";
  }
  if (baselineCommand && baselineCommand.exit_code === 0) return "new";
  return "unknown";
}

export function writeBaseline(root, config, task, names) {
  const results = runChecks(root, config, task.dir, { names, stopOnFailure: false });
  const provenance = collectProvenance(root, config);
  const baseline = {
    schema: 1,
    at: provenance.at,
    task: task.meta.id,
    node: provenance.node,
    os: provenance.os,
    package_manager: provenance.package_manager,
    config_sha256: provenance.config_sha256,
    vcs: provenance.vcs,
    vcs_revision: provenance.vcs_revision,
    vcs_dirty: provenance.vcs_dirty,
    commands: results.map((result) => ({
      name: result.name,
      command: result.command,
      exit_code: result.exit_code,
      started_at: result.started_at,
      finished_at: result.finished_at,
      stdout_tail: result.stdout_tail,
      stderr_tail: result.stderr_tail,
      log: result.log,
      signature: errorSignature(result),
    })),
  };
  const evidenceDir = path.join(task.dir, "evidence");
  ensureDir(evidenceDir);
  const file = path.join(evidenceDir, "baseline.json");
  writeJson(file, baseline);
  task.meta.baseline = {
    at: baseline.at,
    config_sha256: baseline.config_sha256,
    commands: baseline.commands.map(({ name, command, exit_code, signature }) => ({
      name,
      command,
      exit_code,
      signature,
    })),
    evidence: "evidence/baseline.json",
  };
  writeTask(task, task.meta, task.body);
  return { baseline, results, file };
}

function logRelative(task, check) {
  const raw = String(check.log || "");
  if (!raw) return "";
  const absolute = path.isAbsolute(raw) ? raw : path.resolve(task.dir, raw);
  const rel = path.relative(task.dir, absolute).replaceAll(path.sep, "/");
  return rel.startsWith("..") || path.isAbsolute(rel) ? raw : rel;
}

function section(text, names) {
  const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
  const start = lines.findIndex((line) => {
    const heading = line.match(/^(#{2,6})\s+(.+)$/);
    if (!heading) return false;
    const name = heading[2].replace(/[（(].*?[）)]/g, "").trim();
    return names.some((item) => name.toLowerCase().startsWith(item.toLowerCase()));
  });
  if (start < 0) return "";
  const level = lines[start].match(/^#+/)[0].length;
  const body = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const heading = lines[index].match(/^(#{1,6})\s+/);
    if (heading && heading[1].length <= level) break;
    body.push(lines[index]);
  }
  return body.join("\n").trim();
}

function bullets(text, limit = 6) {
  const items = String(text || "").split(/\r?\n/).filter((line) => /^\s*[-*]\s+/.test(line));
  if (items.length) return items.slice(0, limit).join("\n");
  const paragraphs = String(text || "").split(/\r?\n\s*\r?\n/).map((line) => line.trim()).filter(Boolean);
  return paragraphs.slice(0, limit).join("\n\n");
}

export function writeChanges(task) {
  const meta = task.meta;
  const prdFile = path.join(task.dir, meta.artifacts?.prd || "PRD.md");
  const prd = readText(prdFile);
  const checks = Array.isArray(meta.checks) ? meta.checks : [];
  const title = shortTitle(meta, prd);
  const checkLines = checks.length
    ? checks.map((check) => {
        const classification = check.exit_code === 0 || !check.classification
          ? ""
          : `，${classificationBi(check.classification)}`;
        const result = check.exit_code === 0 ? "通过（PASS）" : `失败（FAIL，exit ${check.exit_code}${classification}）`;
        const log = logRelative(task, check);
        return `- ${checkBi(check.name)}：${result}（\`${check.command}\`${log ? `，日志 \`${log}\`` : ""}）`;
      })
    : ["- 未运行检查。"];
  const verified = meta.gates?.verified && typeof meta.gates.verified === "object" ? meta.gates.verified : {};
  const confirmation = String(verified.confirmation || "").trim();
  const appUrl = String(verified.app_url || "").trim();
  const verificationLines = [
    "- 验收依据：PRD「人工验收」清单。",
    confirmation
      ? `- 确认记录：${verified.by || "-"} · ${verified.at || "-"} · “${confirmation}”`
      : "- 确认记录：待用户按 PRD 清单核对；记录验收门禁时写入确认。",
    appUrl ? `- 应用地址：${appUrl}` : "- 应用地址：未记录（可选）。",
  ];
  const nonGoals = section(prd, ["非目标", "Out of Scope"]);
  const impact = [
    nonGoals ? `非目标（不做）：\n${bullets(nonGoals)}` : "",
    "影响范围：以修改说明和 PRD 的方案/非目标为准。",
    "可逆性：按可逆变更处理；如涉及数据、权限、发布或跨团队接口，请补充影响范围与回滚步骤。",
  ].filter(Boolean).join("\n\n");
  const exceptions = Array.isArray(meta.exceptions) ? meta.exceptions : [];
  const exceptionLines = exceptions.length
    ? exceptions.map((item) => {
        const signature = item.signature ? `；签名：${String(item.signature).slice(0, 120)}` : "";
        return `- ${item.name}：${classificationBi(item.classification || "pre-existing")}；${item.reason || "用户确认例外"}${signature}`;
      }).join("\n")
    : "无。";
  const changed = meta.checks?.[0]?.provenance?.changed_files || [];
  const changedLines = changed.length
    ? changed.map((file) => `- ${file}`).join("\n")
    : "- 未记录（无 VCS 或工作区状态不可用）；提交前用 `git status` / `svn status` 核对。";
  const text = `# 变更说明 · ${title}

> 由 solmet 生成，可直接用作 commit message 或 PR 描述草稿；修改后请重新运行 \`solmet check\` 刷新。

## 修改说明

${meta.request || meta.title}

## 影响分析

${impact}

## 检查结果

${checkLines.join("\n")}

## 人工验收

${verificationLines.join("\n")}

## 变更文件

${changedLines}

## 例外

${exceptionLines}
`;
  const file = path.join(task.dir, meta.artifacts?.changes || "CHANGES.md");
  writeText(file, text);
  return file;
}

function hasContent(text) {
  return String(text || "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/待补充/g, "")
    .trim().length > 0;
}

export function validateDocs(task) {
  const errors = [];
  const prd = path.join(task.dir, task.meta.artifacts?.prd || "PRD.md");
  if (!fs.existsSync(prd)) return ["缺少 PRD.md"];
  const prdText = fs.readFileSync(prd, "utf8");
  if (prdText.includes("solmet:draft") || prdText.includes("<任务标题>")) {
    errors.push("PRD.md 仍有草稿标记或占位符");
  }
  const required = [
    ["问题/Problem", ["问题", "Problem"]],
    ["目标行为/Target behavior", ["目标行为", "预期行为", "Target Behavior", "Expected Behavior", "方案", "Solution", "Approach"]],
    ["非目标/Out of Scope", ["非目标", "Out of Scope"]],
  ];
  for (const [label, names] of required) {
    if (!hasContent(section(prdText, names))) errors.push(`PRD.md 缺少非空的“${label}”小节`);
  }
  const acceptance = section(prdText, ["人工验收", "Manual Acceptance", "验收清单"]);
  const itemPrefix = /^\s*(?:[-*]\s+(?:A\d+[.、:：]\s*)?|\d+[.)]\s+|A\d+[.、:：]\s+)/i;
  const items = acceptance
    .split(/\r?\n/)
    .filter((line) => itemPrefix.test(line))
    .filter((line) => hasContent(line.replace(itemPrefix, "")));
  if (!acceptance) errors.push("PRD 缺少“人工验收”小节");
  else if (!items.length) errors.push("PRD 的“人工验收”至少需要 1 条可观察项");
  return errors;
}
