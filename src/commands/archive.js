import path from "node:path";
import { loadTask, parseArgs, printJson } from "./common.js";
import { writeChanges } from "../lib/check.js";
import { refreshAgents } from "../lib/agents.js";
import { archiveTask } from "../lib/memory.js";
import { relative } from "../lib/fsx.js";
import { sha256File } from "../lib/task.js";

export function runArchive(args) {
  const { flags } = parseArgs(args);
  const { root, task } = loadTask(flags);
  if (task.meta.status !== "verified" && !flags.force) {
    throw new Error(`任务状态（status）是 ${task.meta.status}，只有已验收（verified）后才能归档（archive）；测试时可加 --force`);
  }
  if (task.meta.gates?.verified?.status === "approved") {
    writeChanges(task);
    task.meta.gates.verified.changes_sha256 = sha256File(
      path.join(task.dir, task.meta.artifacts?.changes || "CHANGES.md")
    );
  }
  const result = archiveTask(root, task);
  refreshAgents(root);
  if (flags.json) {
    printJson({
      ok: true,
      task: relative(root, result.target),
      journal: relative(root, result.journal),
    });
    return 0;
  }
  console.log(`已归档（archived）：${relative(root, result.target)}`);
  console.log(`已写日志（journal）：${relative(root, result.journal)}`);
  console.log("如有可复用知识：先运行 `solmet skill memory-recording` 再写入 .solmet/spec 或 .solmet/research；不要凭印象直接写。");
  return 0;
}
