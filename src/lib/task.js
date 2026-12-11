import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { readText, writeText, nowIso, relative, today } from "./fsx.js";
import { ACTIVE_DIR, ARCHIVE_DIR, TASKS_DIR } from "./paths.js";

const META_START = "<!-- solmet";
const META_END = "-->";

export function slugify(value) {
  const base = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || `task-${Date.now()}`;
}

export function taskRoot(root) {
  return path.join(root, ".solmet", TASKS_DIR);
}

export function activeRoot(root) {
  return path.join(taskRoot(root), ACTIVE_DIR);
}

export function archiveRoot(root) {
  return path.join(taskRoot(root), ARCHIVE_DIR);
}

export function readTask(file) {
  const text = readText(file);
  const start = text.indexOf(META_START);
  const end = text.indexOf(META_END, start);
  if (start < 0 || end < 0) throw new Error(`TASK.md 缺少 solmet 元数据：${file}`);
  const raw = text.slice(start + META_START.length, end).trim();
  let meta;
  try {
    meta = JSON.parse(raw);
  } catch (error) {
    throw new Error(`TASK.md 元数据不是合法 JSON：${error.message}`);
  }
  const body = (text.slice(0, start) + text.slice(end + META_END.length)).trim() + "\n";
  return { meta, body, file, dir: path.dirname(file) };
}

export function writeTask(task, meta, body) {
  meta.updated_at = nowIso();
  const text = `${body.trim()}\n\n${META_START}\n${JSON.stringify(meta, null, 2)}\n${META_END}\n`;
  writeText(task.file, text);
}

export function newTaskMeta({ id, title, request, root }) {
  const now = nowIso();
  return {
    schema: 1,
    id,
    title,
    request,
    status: "draft",
    created_at: now,
    updated_at: now,
    project_root: root,
    artifacts: {
      prd: "PRD.md",
      notes: "NOTES.md",
      changes: "CHANGES.md",
    },
    gates: {
      spec: { status: "pending" },
      verified: { status: "pending" },
    },
    checks: [],
    spec_sha256: null,
  };
}

export function sha256File(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

export function sha256Text(text) {
  return crypto.createHash("sha256").update(text).digest("hex");
}

export function taskFile(dir) {
  return path.join(dir, "TASK.md");
}

export function findTask(root, explicit = "") {
  if (explicit) {
    const resolved = path.resolve(root, explicit);
    const file = fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()
      ? taskFile(resolved)
      : resolved;
    if (!fs.existsSync(file)) throw new Error(`TASK.md 不存在：${file}`);
    return readTask(file);
  }
  const dirs = fs.existsSync(activeRoot(root))
    ? fs.readdirSync(activeRoot(root), { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => path.join(activeRoot(root), entry.name))
        .filter((dir) => fs.existsSync(taskFile(dir)))
    : [];
  if (dirs.length === 0) throw new Error("没有进行中的任务；仅当用户要求代码变更（新功能、修改、修复）时才运行 solmet start");
  if (dirs.length > 1) {
    throw new Error(
      `有多个进行中的任务，请用 --task 指定：\n${dirs
        .map((dir) => `- ${relative(root, dir)}`)
        .join("\n")}`
    );
  }
  return readTask(taskFile(dirs[0]));
}

export function refreshTaskState(task) {
  const meta = task.meta;
  let changed = false;
  const prd = path.join(task.dir, meta.artifacts?.prd || "PRD.md");
  const spec = meta.gates?.spec;
  if (spec?.status === "approved") {
    if (!fs.existsSync(prd) || sha256File(prd) !== spec.prd_sha256) {
      spec.status = "stale";
      meta.status = "draft";
      changed = true;
    }
    if (changed) {
      meta.gates.verified = { status: "pending" };
    }
  }
  const verified = meta.gates?.verified;
  if (verified?.status === "approved") {
    const changes = path.join(task.dir, meta.artifacts?.changes || "CHANGES.md");
    const currentChecks = sha256Text(JSON.stringify(meta.checks || []));
    const stale =
      !fs.existsSync(prd) ||
      sha256File(prd) !== verified.prd_sha256 ||
      !fs.existsSync(changes) ||
      sha256File(changes) !== verified.changes_sha256 ||
      currentChecks !== verified.checks_sha256;
    if (stale) {
      verified.status = "stale";
      meta.status = "verifying";
      changed = true;
    }
  }
  if (changed) writeTask(task, meta, task.body);
  return task;
}

export function setStatus(task, status) {
  task.meta.status = status;
  writeTask(task, task.meta, task.body);
}

export function statusLabel(status) {
  return {
    draft: "draft",
    "spec-ready": "spec-ready",
    implementing: "implementing",
    verifying: "verifying",
    verified: "verified",
    archived: "archived",
  }[status] || status;
}

export function nextAction(meta) {
  if (meta.status === "draft") {
    return "编写 PRD 与人工验收清单（`solmet skill spec`）；确认后记录规格门禁（`solmet gate spec --approve --confirmation \"<原话>\"`）";
  }
  if (meta.status === "spec-ready") {
    return "按规格实现（`solmet skill implement`）；实现前先运行检查记录基线（`solmet check`），完成后再次运行检查";
  }
  if (meta.status === "implementing") {
    return "修复检查失败项，再运行检查（`solmet check`）；不要放宽断言";
  }
  if (meta.status === "verifying") {
    return "按 PRD 的人工验收清单核对；确认后记录验收门禁并归档（先 `solmet gate verified --approve --confirmation \"<原话>\"`，随后 `solmet archive`）";
  }
  if (meta.status === "verified") {
    return "任务已验收；归档（`solmet archive`）";
  }
  return "已完成（archived）";
}

export function makeTaskId(title) {
  return `${today()}-${slugify(title)}`;
}
