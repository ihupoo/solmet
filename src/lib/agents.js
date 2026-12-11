import fs from "node:fs";
import path from "node:path";
import { buildCatalog } from "./catalog.js";
import { readConfig } from "./config.js";
import { readText, writeText } from "./fsx.js";

const START = "<!-- solmet:start -->";
const END = "<!-- solmet:end -->";

const CHECK_LABELS = {
  build: "构建",
  typecheck: "类型检查",
  lint: "静态检查",
  test: "测试",
};

export function buildAgentsBlock(config, root = "") {
  const commands = config.commands || {};
  const commandLines = Object.entries(commands)
    .filter(([, value]) => value)
    .map(([name, value]) => `- ${CHECK_LABELS[name] || name}（${name}）：\`${value}\``)
    .join("\n") || "- 尚未检测到命令；请编辑 .solmet/config.json";
  return `${START}
# solmet

本项目使用 solmet 管理任务与记忆：任务状态只在 \`.solmet/tasks/active/<task>/TASK.md\`，长期知识在 \`.solmet/spec/\`、\`.solmet/research/\`、\`.solmet/journal/\`。

## 工作方式

1. 无进行中任务时先分类本轮请求：纯咨询（问流程/用法、解释代码、看日志只读排查且不改文件）直接回答，不运行 \`solmet start\`，不在 \`.solmet\` 写任务状态；trivial 类小改动（≤2 个文件、≤30 行、纯前端界面或文案、可逆、无接口/数据/权限/依赖变化）先一句话提议直接改，用户同意才跳过，改变行为或决定时用 \`solmet remember\` 留痕；其余变更（新功能、修改、修复）一律进入任务流程，不要问是否建任务；意图模糊或范围不清时先澄清或给方案，排查或澄清后确定要改的，仍必须 start；用户表示本轮不走任务流程时，尊重并只跳过本轮。任务按交付划分：延续当前任务目标、无新验收标准的修正、返工、验证类请求并入进行中任务（更新其 PRD/CHANGES），不为单条消息新开任务；出现新验收目标才新建。用户明确授权直做（如“本会话直接做、不用逐条确认”）时：任务照建、PRD 照写但不阻塞——播报一句要点后以授权原话记录 spec 门禁并直接实现；仅在触及接口/数据/权限/依赖或不可逆操作时停一次确认；收尾验收仍需用户确认一次；授权持续到用户收回，AI 不得自行进入。
2. 进入任务流程时用用户原话运行 \`solmet start "<需求>"\`；标题由 CLI 自动派生，不需要手动传 \`--title\`。再读它打印的 brief，按输出的“下一步技能（Next skill）”运行 \`solmet skill <name>\` 并执行；**每次状态变化后重新运行 \`solmet brief\`**。建任务不等于开始实现：先完成 grill/spec 和人工确认再写代码（用户授权直做时例外：规格照写，以授权原话记录门禁，不逐条等待）。
3. 已有进行中任务时，询问进度或继续任务先运行 \`solmet brief\`（多个任务用 \`--task\`），按 Next skill 执行。
4. 人工门只记录用户明确原话；检查结果由 \`solmet check\` 记录。
5. \`verifying\` 阶段必须加载 \`solmet skill check\`，按 PRD 的人工验收清单核对；\`--app-url\` 可选。未记录人工确认前不得运行 \`gate verified\`；用户确认验收后，同一轮依次运行 \`gate verified\` 与 \`solmet archive\`，不留待验收任务堆积。
6. 用户可见回复用“中文（English/原命令）”，命令放在代码格式中。
7. 实现前先运行 \`solmet check\` 记录基线（任务首次检查且工作区无改动时自动存档，不评分）；然后再改代码。检查失败且在基线中同样失败时，最多一次诊断就停下来问。
8. 不要修改人工验收预期或放宽断言来通过检查；不要在没有人工确认时运行 gate 或 archive，也不要创建第二套任务状态。
9. 不用 sed/perl 改配置，不切换全局 Node；共享构建配置的改动必须经用户同意并记录例外。
10. 问“上次/之前怎么定的”先运行 \`solmet recall "<关键词>"\`；结果是历史记录，以代码为准。
11. 没有任务的讨论、调试结论或架构决定用 \`solmet remember --title "<主题>" --summary "<结论与依据>"\` 记录，可加 \`--topic\` 或 \`--spec\`；任务内知识仍由 archive 与 \`solmet skill memory-recording\` 负责。

## 检查命令

${commandLines}
${root ? `\n${buildCatalog(root)}\n` : ""}
<!-- solmet:end -->`;
}

export function upsertAgentsBlock(root, block) {
  const file = path.join(root, "AGENTS.md");
  const existing = readText(file, "");
  if (!existing.trim()) {
    writeText(file, block + "\n");
    return file;
  }
  const start = existing.indexOf(START);
  const end = existing.indexOf(END, start);
  if (start >= 0 && end >= 0) {
    const next = existing.slice(0, start) + block + existing.slice(end + END.length);
    writeText(file, next);
  } else {
    writeText(file, existing.trimEnd() + "\n\n" + block + "\n");
  }
  return file;
}

export function refreshAgents(root) {
  const config = readConfig(root);
  return upsertAgentsBlock(root, buildAgentsBlock(config, root));
}

export function hasAgentsBlock(root) {
  const text = readText(path.join(root, "AGENTS.md"), "");
  return text.includes(START) && text.includes(END);
}

export function agentsFileExists(root) {
  return fs.existsSync(path.join(root, "AGENTS.md"));
}
