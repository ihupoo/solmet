import { readConfig } from "../lib/config.js";
import { createMap, mapStatus, writeSkeleton } from "../lib/map.js";
import { parseArgs, printJson, projectRoot } from "./common.js";

function printStatus(status) {
  if (!status.exists) {
    console.log(`项目地图：未建立（${status.path}）`);
    console.log(status.guidance);
    return;
  }
  console.log(`项目地图：${status.path}`);
  console.log(`状态：存在 · ${status.bytes} B · 骨架=${status.skeleton ? "yes" : "no"}`);
  if (!status.meta) {
    console.log("元数据：无法解析；使用前请修复");
  } else {
    const scope = Array.isArray(status.meta.scope) ? status.meta.scope : [];
    const unknowns = Array.isArray(status.meta.unknowns) ? status.meta.unknowns : [];
    console.log(
      `依据：${status.meta.source_commit || "-"} · 更新：${status.meta.updated_at || "-"}`
    );
    console.log(
      `覆盖：${scope.join(", ") || "-"} · 置信：${status.meta.confidence || "unknown"}`
    );
    if (unknowns.length) {
      console.log(`未覆盖：${unknowns.join(", ")}`);
    }
  }
  if (status.changed_since_map) {
    console.log(`提示：当前 HEAD 是 ${status.head}，地图依据的 commit 已变化，使用前核对代码。`);
  }
  console.log(status.guidance);
}

export function runMap(args) {
  const { flags } = parseArgs(args);
  if (flags.init && flags.skeleton) {
    throw new Error("--init 与 --skeleton 不能同时使用");
  }
  const root = projectRoot(flags);
  readConfig(root);
  let status;
  let action = "status";
  let created = null;
  if (flags.skeleton) {
    action = "skeleton";
    created = writeSkeleton(root).created;
  } else if (flags.init) {
    action = "init";
    created = createMap(root).created;
  }
  status = mapStatus(root);
  const payload = { ok: true, action, created, ...status };
  if (flags.json) {
    printJson(payload);
    return 0;
  }
  if (action === "init") {
    console.log(created ? "已创建项目地图模板。" : "项目地图已存在，未覆盖。");
  } else if (action === "skeleton") {
    console.log(created ? "已创建项目地图并生成结构骨架。" : "已更新结构骨架，当前事实未改动。");
  }
  printStatus(status);
  return 0;
}
