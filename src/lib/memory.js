import fs from "node:fs";
import path from "node:path";
import { ensureDir, listFiles, nowIso, readText, relative, today, writeText } from "./fsx.js";
import { archiveRoot, readTask, taskFile, writeTask } from "./task.js";

function terms(query) {
  const raw = String(query || "").toLowerCase();
  const chunks = raw.split(/[^\p{L}\p{N}]+/gu).filter((item) => item.length >= 2);
  const result = new Set(chunks);
  for (const chunk of chunks) {
    if (/[\u4e00-\u9fff]/.test(chunk)) {
      for (let i = 0; i < chunk.length - 1; i += 1) result.add(chunk.slice(i, i + 2));
    }
  }
  return [...result].slice(0, 24);
}

function snippet(text, words) {
  const lines = text.split(/\r?\n/);
  const index = lines.findIndex((line) => words.some((word) => line.toLowerCase().includes(word)));
  const start = Math.max(0, index < 0 ? 0 : index - 1);
  return lines.slice(start, start + 4).join(" ").replace(/\s+/g, " ").slice(0, 260);
}

export function recall(root, query) {
  const words = terms(query);
  if (words.length === 0) return [];
  const candidates = [
    ...listFiles(path.join(root, ".solmet", "spec"), ".md"),
    ...listFiles(path.join(root, ".solmet", "research"), ".md"),
  ].filter(
    (file) =>
      !["index.md", "readme.md", "project-context.md"].includes(path.basename(file).toLowerCase())
  );
  const scored = candidates.map((file) => {
    const text = readText(file);
    const lower = text.toLowerCase();
    let score = 0;
    for (const word of words) {
      const count = lower.split(word).length - 1;
      score += count * (path.basename(file).toLowerCase().includes(word) ? 3 : 1);
    }
    return { file, text, score };
  });
  return scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((item) => ({
      path: relative(root, item.file),
      title: path.basename(item.file, ".md"),
      snippet: snippet(item.text, words),
    }));
}

export function appendJournal(root, { title, taskPath, meta }) {
  const dir = path.join(root, ".solmet", "journal");
  ensureDir(dir);
  const file = path.join(dir, `${today()}.md`);
  const checks = (meta.checks || [])
    .map((check) => `${check.name}: ${check.exit_code === 0 ? "PASS" : "FAIL"}`)
    .join(", ") || "none";
  const lines = [
    "",
    `## ${new Date().toISOString()} · ${title}`,
    "",
    `- Task: [${title}](${taskPath})`,
    `- Gates: spec=${meta.gates?.spec?.status || "pending"}, verified=${meta.gates?.verified?.status || "pending"}`,
    `- Checks: ${checks}`,
    `- Durable rule: 如本次产生了长期约定，请用 memory-recording 技能更新 spec/research；journal 不复制规则正文。`,
    "",
  ];
  fs.appendFileSync(file, lines.join("\n"), "utf8");
  return file;
}

export function writeIndex(root) {
  const active = activeTasks(root);
  const archived = archivedTasks(root);
  const rows = (items) => items.length
    ? items.map((item) => {
        const meta = item.meta;
        return `| ${meta.title} | ${meta.status} | ${relative(root, item.dir)} | ${String(meta.updated_at || "").slice(0, 19)} |`;
      }).join("\n")
    : "| - | - | - | - |";
  const text = `# solmet tasks

> 由 solmet 生成，不要手改。

## Active

| Title | Status | Path | Updated |
|---|---|---|---|
${rows(active)}

## Archive

| Title | Status | Path | Updated |
|---|---|---|---|
${rows(archived)}
`;
  const file = path.join(root, ".solmet", "tasks", "INDEX.md");
  writeText(file, text);
  return file;
}

export function hasActiveTasks(root) {
  const dir = path.join(root, ".solmet", "tasks", "active");
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
      .some((entry) => entry.isDirectory() && fs.existsSync(taskFile(path.join(dir, entry.name))));
  } catch {
    return false;
  }
}

export function activeTasks(root) {
  const dir = path.join(root, ".solmet", "tasks", "active");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(dir, entry.name))
    .filter((taskDir) => fs.existsSync(taskFile(taskDir)))
    .map((taskDir) => readTask(taskFile(taskDir)));
}

export function archivedTasks(root) {
  const dir = archiveRoot(root);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(dir, entry.name))
    .filter((taskDir) => fs.existsSync(taskFile(taskDir)))
    .map((taskDir) => readTask(taskFile(taskDir)));
}

export function archiveTask(root, task) {
  const targetBase = path.join(archiveRoot(root), path.basename(task.dir));
  let target = targetBase;
  let counter = 2;
  while (fs.existsSync(target)) {
    target = `${targetBase}-${counter}`;
    counter += 1;
  }
  task.meta.status = "archived";
  task.meta.archived_at = nowIso();
  writeTask(task, task.meta, task.body);
  fs.renameSync(task.dir, target);
  const journal = appendJournal(root, {
    title: task.meta.title,
    taskPath: relative(root, path.join(target, "TASK.md")),
    meta: task.meta,
  });
  writeIndex(root);
  return { target, journal };
}
