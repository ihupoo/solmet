import fs from "node:fs";
import path from "node:path";
import { projectRoot, parseArgs, printJson } from "./common.js";
import { readConfig } from "../lib/config.js";
import { activeRoot, makeTaskId, newTaskMeta, taskFile, writeTask } from "../lib/task.js";
import { buildBrief } from "../lib/brief.js";
import { writeIndex } from "../lib/memory.js";
import { ensureDir, readText, writeText } from "../lib/fsx.js";
import { TEMPLATE_ROOT } from "../lib/paths.js";
import { deriveTitle } from "../lib/title.js";

function template(root, name) {
  const projectTemplate = path.join(root, ".solmet", "templates", name);
  return readText(fs.existsSync(projectTemplate) ? projectTemplate : path.join(TEMPLATE_ROOT, name));
}

const MSYS_PREFIX = /^[A-Za-z]:[\\/]+Program Files[\\/]+Git(?=[\\/])/i;

function normalizeArg(value) {
  return String(value || "").replace(MSYS_PREFIX, "").replace(/^\\/, "/").trim();
}

export function runStart(args) {
  const { positional, flags } = parseArgs(args);
  const root = projectRoot(flags);
  const config = readConfig(root);
  const request = normalizeArg(positional.join(" "));
  if (!request) throw new Error('必须提供任务描述，例如：solmet start "列表筛选"');
  const title = deriveTitle(request, normalizeArg(flags.title));
  const id = makeTaskId(title);
  let taskDir = path.join(activeRoot(root), id);
  let counter = 2;
  while (fs.existsSync(taskDir)) {
    taskDir = path.join(activeRoot(root), `${id}-${counter}`);
    counter += 1;
  }
  ensureDir(taskDir);
  const prd = template(root, "PRD.md").replaceAll("<任务标题>", title);
  writeText(path.join(taskDir, "PRD.md"), prd);
  const body = template(root, "TASK.md")
    .replaceAll("<任务标题>", title)
    .replaceAll("<任务请求>", request);
  const meta = newTaskMeta({ id, title, request, root });
  const task = { meta, body, file: taskFile(taskDir), dir: taskDir };
  writeTask(task, meta, body);
  writeIndex(root);
  const brief = buildBrief(root, task, config);
  if (flags.json) {
    printJson({ ok: true, task: taskDir, meta, brief });
    return 0;
  }
  console.log(`已创建任务：${taskDir}`);
  console.log(brief);
  return 0;
}
