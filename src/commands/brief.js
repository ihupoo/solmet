import { loadTask, parseArgs, printJson } from "./common.js";
import { buildBrief } from "../lib/brief.js";

export function runBrief(args) {
  const { flags } = parseArgs(args);
  const { root, config, task } = loadTask(flags);
  const brief = buildBrief(root, task, config);
  if (flags.json) {
    printJson({ ok: true, task: task.dir, status: task.meta.status, brief });
    return 0;
  }
  console.log(brief);
  return 0;
}
