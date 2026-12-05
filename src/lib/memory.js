import fs from "node:fs";
import path from "node:path";
import { ensureDir, listFilesDeep, nowIso, readText, relative, today, writeText } from "./fsx.js";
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

function parseQuery(query) {
  const phrases = [];
  const rest = String(query || "").replace(/"([^"]+)"|“([^”]+)”/g, (_match, plain, curly) => {
    phrases.push(String(plain || curly).trim().toLowerCase());
    return " ";
  });
  return { phrases: phrases.filter(Boolean), terms: terms(rest) };
}

function clip(text, limit) {
  const value = String(text || "");
  return value.length > limit ? `${value.slice(0, Math.max(0, limit - 1))}…` : value;
}

function snippet(text, needles, limit) {
  const lines = String(text || "").replace(/<!-- solmet[\s\S]*?-->/g, "").split(/\r?\n/);
  const index = lines.findIndex((line) => needles.some((word) => line.toLowerCase().includes(word)));
  const start = Math.max(0, index < 0 ? 0 : index - 1);
  return clip(lines.slice(start, start + 4).join(" ").replace(/\s+/g, " ").trim(), limit);
}

function docTitle(text, file) {
  const heading = String(text || "").match(/^#\s+(.+?)\s*$/m);
  const title = heading
    ? heading[1].replace(/^PRD\s*[·:：-]\s*/i, "").replace(/^变更说明\s*[·:：-]\s*/i, "").trim()
    : "";
  return title || path.basename(file, ".md");
}

function memoryDocs(root) {
  const state = path.join(root, ".solmet");
  return [
    ...listFilesDeep(path.join(state, "spec"), ".md"),
    ...listFilesDeep(path.join(state, "research"), ".md"),
  ]
    .filter((file) => {
      if (relative(root, file).toLowerCase().includes("/decisions/")) return false;
      return !["index.md", "readme.md", "project-context.md"].includes(path.basename(file).toLowerCase());
    })
    .map((file) => ({
      file,
      source: relative(root, file).toLowerCase().startsWith(".solmet/spec/") ? "spec" : "research",
    }));
}

function archiveDocs(root) {
  const dir = archiveRoot(root);
  if (!fs.existsSync(dir)) return [];
  const docs = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    for (const name of ["TASK.md", "PRD.md", "CHANGES.md"]) {
      const file = path.join(dir, entry.name, name);
      if (fs.existsSync(file)) docs.push({ file, source: "archive" });
    }
  }
  return docs;
}

function journalDocs(root) {
  return listFilesDeep(path.join(root, ".solmet", "journal"), ".md")
    .map((file) => ({ file, source: "journal" }));
}

function archiveTaskMeta(root, file, cache) {
  let dir = path.dirname(file);
  const base = archiveRoot(root);
  while (!fs.existsSync(taskFile(dir))) {
    const parent = path.dirname(dir);
    if (parent === dir || path.relative(base, parent).startsWith("..")) return null;
    dir = parent;
  }
  if (cache.has(dir)) return cache.get(dir);
  let meta;
  try {
    ({ meta } = readTask(taskFile(dir)));
  } catch {
    return null;
  }
  const checks = Array.isArray(meta.checks) ? meta.checks : [];
  const value = {
    task: relative(root, dir),
    date: String(meta.created_at || meta.updated_at || "").slice(0, 10),
    updated_at: meta.updated_at || "",
    status: meta.status || "",
    gates: {
      spec: meta.gates?.spec?.status || "pending",
      verified: meta.gates?.verified?.status || "pending",
    },
    checks: checks.length
      ? `${checks.filter((check) => check.exit_code === 0).length}/${checks.length} passed`
      : "none",
  };
  cache.set(dir, value);
  return value;
}

function sourceDocs(root, source) {
  if (source === "memory") return memoryDocs(root);
  if (source === "archive") return archiveDocs(root);
  if (source === "all") return [...memoryDocs(root), ...archiveDocs(root), ...journalDocs(root)];
  return [];
}

export function recall(root, query, options = {}) {
  const parsed = parseQuery(query);
  if (!parsed.phrases.length && !parsed.terms.length) return [];
  const needles = [...parsed.phrases, ...parsed.terms];
  const limit = Math.max(1, Number(options.limit) || 3);
  const maxChars = Math.max(80, Number(options.maxChars) || 300);
  const cache = new Map();
  return sourceDocs(root, options.source || "memory")
    .map((doc) => {
      const text = readText(doc.file);
      const lower = text.toLowerCase();
      let score = 0;
      for (const phrase of parsed.phrases) {
        if (!lower.includes(phrase)) return null;
        score += 12 + Math.min(lower.split(phrase).length - 1, 5);
      }
      const name = path.basename(doc.file).toLowerCase();
      for (const term of parsed.terms) {
        const count = lower.split(term).length - 1;
        if (count) score += Math.min(count, 8) * (name.includes(term) ? 3 : 1);
      }
      if (score === 0) return null;
      const stat = fs.statSync(doc.file);
      return { ...doc, text, score, mtime: stat.mtimeMs, updated_at: stat.mtime.toISOString() };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || b.mtime - a.mtime)
    .slice(0, limit)
    .map((item) => {
      const task = item.source === "archive" ? archiveTaskMeta(root, item.file, cache) : null;
      return {
        path: relative(root, item.file),
        title: docTitle(item.text, item.file),
        snippet: snippet(item.text, needles, maxChars),
        source: item.source,
        updated_at: task?.updated_at || item.updated_at,
        ...(task
          ? {
              task: {
                task: task.task,
                date: task.date,
                status: task.status,
                gates: task.gates,
                checks: task.checks,
              },
            }
          : {}),
      };
    });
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
