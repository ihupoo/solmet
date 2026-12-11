import fs from "node:fs";
import path from "node:path";
import { mapFile } from "./map.js";
import { recall } from "./memory.js";
import { nextAction } from "./task.js";
import { relative } from "./fsx.js";
import { nextSkillBi, statusBi } from "./labels.js";

function fileState(file) {
  return fs.existsSync(file) ? "exists" : "missing";
}

export function nextSkill(meta) {
  if (meta.status === "draft") return "spec";
  if (meta.status === "spec-ready" || meta.status === "implementing") return "implement";
  if (meta.status === "verifying") return "check";
  if (meta.status === "verified") return "archive";
  return "archive";
}

export function buildBrief(root, task, config) {
  const meta = task.meta;
  const prd = path.join(task.dir, meta.artifacts?.prd || "PRD.md");
  const notes = path.join(task.dir, meta.artifacts?.notes || "NOTES.md");
  const skill = nextSkill(meta);
  const memory = recall(root, `${meta.title} ${meta.request || ""}`);
  const lines = [
    `# 任务简报（brief）· ${meta.title}`,
    "",
    `- 任务（Task）：${meta.id}`,
    `- 状态（Status）：${statusBi(meta.status)}`,
    `- 下一步（Next action）：${nextAction(meta)}`,
    `- 下一步技能（Next skill）：\`solmet skill ${skill}\`（${nextSkillBi(skill)}）`,
    "",
    "## 必读",
    `- PRD.md: ${fileState(prd)}`,
    `- NOTES.md: ${fs.existsSync(notes) ? "exists" : "可选（scope 例外时创建）"}`,
    `- TASK.md: ${path.join(task.dir, "TASK.md")}`,
  ];
  const map = mapFile(root);
  if (fs.existsSync(map)) {
    lines.push("", "## 项目地图", `- ${relative(root, map)}（按需读相关段落；代码优先）`);
  }
  lines.push(
    "",
    "## 规则",
    "- 代码前必须有已确认的 PRD；不要先写业务代码再补。",
    "- 不要为了让检查变绿而修改人工验收预期或放宽断言。",
    "- 人工门只记录用户明确确认；沉默/含糊/未回复不放行。",
    "- 检查结果由 solmet check 记录；不要手填通过。",
  );
  if (memory.length) {
    lines.push("", "## 相关记忆");
    for (const item of memory) {
      lines.push(`- ${item.path}: ${item.snippet}`);
    }
  }
  lines.push("", "## 给用户的确认句", `“${gateQuestion(meta)}”`);
  let text = lines.join("\n");
  if (Buffer.byteLength(text, "utf8") > 2048) {
    const clipped = lines.slice(0, 20).join("\n");
    text = clipped.slice(0, 1900) + "\n...（brief 已截断，详见 TASK.md）";
  }
  return text;
}

export function gateQuestion(meta) {
  if (meta.status === "draft") {
    return "请确认 PRD 的范围、验收标准和人工验收清单；确认后我再开始写代码。";
  }
  if (meta.status === "verifying") {
    return "请按 PRD 的人工验收清单核对；确认后我记录验收门禁并归档。";
  }
  if (meta.status === "verified") {
    return "任务已验收；确认后我归档。";
  }
  return "当前没有待确认的问题。";
}
