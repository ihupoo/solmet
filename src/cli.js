import { runInit } from "./commands/init.js";
import { runStart } from "./commands/start.js";
import { runStatus } from "./commands/status.js";
import { runBrief } from "./commands/brief.js";
import { runGate } from "./commands/gate.js";
import { runCheck } from "./commands/check.js";
import { runArchive } from "./commands/archive.js";
import { runRecall } from "./commands/recall.js";
import { runRemember } from "./commands/remember.js";
import { runDoctor } from "./commands/doctor.js";
import { runSkill } from "./commands/skill.js";
import { runMap } from "./commands/map.js";
import { VERSION } from "./lib/version.js";

const HELP = `solmet ${VERSION}

用法：
  solmet init [--agent qoder] [--vcs git|svn|none] [--force] [--json]
  solmet start "<任务描述>" [--title ...] [--json]
  solmet status [--task <path>] [--json]
  solmet brief [--task <path>] [--json]
  solmet gate spec --approve [--by <人>] --confirmation "<用户原话>"
  solmet gate spec --reject [--by <人>] --reason "..."
  solmet gate verified --approve [--app-url <URL>] [--by <人>] --confirmation "<用户原话>" [--allow-pre-existing]
  solmet check [--task <path>] [--json]
  solmet recall "<查询>" [--source memory|archive|all] [--limit N] [--max-chars N] [--json]
  solmet remember --title "<主题>" --summary "<结论与依据>" [--topic <research文件>] [--spec <spec文件>] [--json]
  solmet archive [--task <path>] [--force] [--json]
  solmet map [--init|--skeleton] [--json]
  solmet doctor [--root <path>] [--deep] [--baseline [--only <名称>|--all]] [--json]
  solmet skill <name>

流程：
  start → grill → spec（PRD + 人工验收）→ gate spec → implement → check → 人工验收 → gate verified → archive

规则：
  - 纯咨询、解释代码、只读排查不建任务；只有产生代码/文件变更才 start。
  - 所有任务走同一流程。人工门只记录用户明确确认。
  - check 运行 build/typecheck/lint/test，记录日志与失败分类；changes 是变更说明草稿，不自动提交。
  - 不执行任何 git/svn 写操作；VCS 只读用于基线溯源。
  - 可选：solmet map 是惰性项目地图，默认不预生成，不参与门禁。
  - 用户只需要 init、描述任务和两次确认；其余由 agent 按 brief 执行。
`;

export async function main(argv) {
  const [command, ...rest] = argv;
  if (!command || command === "--help" || command === "-h" || command === "help") {
    process.stdout.write(HELP);
    return 0;
  }
  if (command === "--version" || command === "-v") {
    process.stdout.write(`solmet ${VERSION}\n`);
    return 0;
  }
  switch (command) {
    case "init":
      return runInit(rest);
    case "start":
      return runStart(rest);
    case "status":
      return runStatus(rest);
    case "brief":
      return runBrief(rest);
    case "gate":
      return runGate(rest);
    case "check":
      return runCheck(rest);
    case "archive":
      return runArchive(rest);
    case "recall":
      return runRecall(rest);
    case "remember":
      return runRemember(rest);
    case "map":
      return runMap(rest);
    case "doctor":
      return runDoctor(rest);
    case "skill":
      return runSkill(rest);
    default:
      throw new Error(`未知命令：${command}\n\n${HELP}`);
  }
}
