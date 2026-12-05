import fs from "node:fs";
import path from "node:path";
import { listFilesDeep, readText, relative } from "./fsx.js";

export const CATALOG_START = "<!-- solmet:catalog:start -->";
export const CATALOG_END = "<!-- solmet:catalog:end -->";
export const CATALOG_LIMIT = 1536;

const EXCLUDED = new Set(["index.md", "readme.md", "project-context.md"]);

function titleOf(text, file) {
  const heading = text.match(/^#\s+(.+?)\s*$/m);
  return heading ? heading[1].trim() : path.basename(file, ".md");
}

function summaryOf(text) {
  const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
  for (const line of lines) {
    const value = line.trim();
    if (!value || /^#{1,6}\s/.test(value) || /^<!--/.test(value) || /^>/.test(value)) continue;
    const cleaned = value.replace(/^[-*]\s+/, "").trim();
    if (!cleaned) continue;
    return cleaned.length > 88 ? `${cleaned.slice(0, 87)}…` : cleaned;
  }
  return "（无摘要）";
}

function topicFiles(root) {
  const state = path.join(root, ".solmet");
  return [...listFilesDeep(path.join(state, "spec"), ".md"), ...listFilesDeep(path.join(state, "research"), ".md")]
    .filter((file) => {
      if (relative(root, file).toLowerCase().includes("/decisions/")) return false;
      return !EXCLUDED.has(path.basename(file).toLowerCase());
    });
}

export function memoryTopics(root, limit = 10) {
  return topicFiles(root)
    .map((file) => {
      const stat = fs.statSync(file);
      const text = readText(file);
      return {
        file,
        title: titleOf(text, file),
        summary: summaryOf(text),
        updated_at: stat.mtime.toISOString(),
        mtime: stat.mtimeMs,
      };
    })
    .sort((a, b) => b.mtime - a.mtime)
    .slice(0, limit);
}

export function buildCatalog(root, limit = 10) {
  const topics = memoryTopics(root, limit);
  const lines = [
    CATALOG_START,
    "## 记忆目录",
    "",
    "> 生成视图，正文以文件为准；问“上次/之前怎么定的”先 `solmet recall \"<关键词>\"`。",
    "",
  ];
  if (!topics.length) lines.push("- 暂无 spec/research 主题。");
  for (const topic of topics) {
    const line = `- ${topic.title}：${topic.summary}（\`${relative(root, topic.file)}\`）`;
    if (Buffer.byteLength([...lines, line, CATALOG_END].join("\n"), "utf8") > CATALOG_LIMIT) break;
    lines.push(line);
  }
  lines.push(CATALOG_END);
  return lines.join("\n");
}
