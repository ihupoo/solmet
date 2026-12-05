import fs from "node:fs";
import path from "node:path";
import { projectRoot, parseArgs, printJson } from "./common.js";
import { readConfig } from "../lib/config.js";
import { activeTasks } from "../lib/memory.js";
import { findTask, nextAction, refreshTaskState } from "../lib/task.js";
import { artifactBi, gateStatusBi, statusBi } from "../lib/labels.js";

function artifactState(task, name) {
  const relative = task.meta.artifacts?.[name];
  if (!relative) return "no";
  return fs.existsSync(path.join(task.dir, relative)) ? "yes" : "no";
}

function checksSummary(meta) {
  if (!meta.checks?.length) return "none";
  const passed = meta.checks.filter((check) => check.exit_code === 0).length;
  return `${passed}/${meta.checks.length} passed`;
}

export function runStatus(args) {
  const { flags } = parseArgs(args);
  const root = projectRoot(flags);
  const config = readConfig(root);
  let task;
  try {
    task = findTask(root, flags.task || "");
  } catch (error) {
    const tasks = activeTasks(root);
    if (tasks.length > 1) {
      if (flags.json) {
        printJson({ ok: true, tasks: tasks.map((item) => item.meta) });
      } else {
        console.log("有多个进行中的任务，请用 --task 指定：");
        for (const item of tasks) {
          console.log(`- ${item.meta.title} · ${item.meta.status} · ${path.relative(root, item.dir)}`);
        }
      }
      return 0;
    }
    throw error;
  }
  refreshTaskState(task);
  const meta = task.meta;
  const payload = {
    ok: true,
    task: task.dir,
    title: meta.title,
    status: meta.status,
    gates: {
      spec: meta.gates?.spec?.status || "pending",
      verified: meta.gates?.verified?.status || "pending",
    },
    checks: checksSummary(meta),
    artifacts: {
      prd: artifactState(task, "prd"),
      notes: artifactState(task, "notes"),
      changes: artifactState(task, "changes"),
    },
    next: nextAction(meta),
    commands: config.commands,
  };
  if (flags.json) {
    printJson(payload);
    return 0;
  }
  const checks = payload.checks === "none"
    ? "无（none）"
    : payload.checks.replace(/\bpassed\b/, "通过（passed）");
  console.log(`任务（Task）：${meta.title}`);
  console.log(`状态（Status）：${statusBi(meta.status)}`);
  console.log(`门禁（Gates）：规格门禁（spec）：${gateStatusBi(payload.gates.spec)} · 验收门禁（verified）：${gateStatusBi(payload.gates.verified)}`);
  console.log(`检查（Checks）：${checks} · 规格（PRD）：${artifactBi(payload.artifacts.prd)} · 笔记（NOTES）：${artifactBi(payload.artifacts.notes)} · 变更说明（CHANGES）：${artifactBi(payload.artifacts.changes)}`);
  console.log(`下一步（Next action）：${payload.next}`);
  return 0;
}
