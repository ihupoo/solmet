import fs from "node:fs";
import path from "node:path";
import { refreshAgents } from "../lib/agents.js";
import { ensureDir, nowIso, readText, relative, today, writeText } from "../lib/fsx.js";
import { parseArgs, printJson, projectRoot } from "./common.js";

const MAX_SUMMARY = 600;

function memoryTarget(root, kind, value) {
  if (value === true) throw new Error(`--${kind === "spec" ? "spec" : "topic"} 需要文件名`);
  const base = path.join(root, ".solmet", kind === "spec" ? "spec" : "research");
  let name = String(value || "").trim();
  if (!name) throw new Error("文件名不能为空");
  if (!name.toLowerCase().endsWith(".md")) name += ".md";
  const file = path.resolve(base, name);
  const rel = path.relative(base, file);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`路径越界：${value}`);
  }
  return file;
}

function upsertSection(text, title, body) {
  const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
  const section = (heading, level) => {
    const start = lines.findIndex((line) => line.trim() === heading);
    if (start < 0) return "";
    let end = lines.length;
    for (let index = start + 1; index < lines.length; index += 1) {
      const match = lines[index].match(/^(#{1,6})\s+/);
      if (match && match[1].length <= level) {
        end = index;
        break;
      }
    }
    return [...lines.slice(0, start), heading, "", body.trimEnd(), "", ...lines.slice(end)]
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trimEnd() + "\n";
  };
  const h2 = section(`## ${title}`, 2);
  if (h2) return h2;
  const h1 = section(`# ${title}`, 1);
  if (h1) return h1;
  return `${String(text || "").trimEnd()}\n\n## ${title}\n\n${body.trimEnd()}\n`;
}

function appendJournal(root, { title, summary, target }) {
  const file = path.join(root, ".solmet", "journal", `${today()}.md`);
  ensureDir(path.dirname(file));
  const lines = ["", `## ${nowIso()} · ${title}`, ""];
  if (target) lines.push(`- Memory: \`${relative(root, target)}\``);
  else lines.push(`- Summary: ${summary.replace(/\r?\n/g, "\n  ")}`);
  lines.push("");
  fs.appendFileSync(file, lines.join("\n"), "utf8");
  return file;
}

export function runRemember(args) {
  const { flags } = parseArgs(args);
  const root = projectRoot(flags);
  const title = String(flags.title || "").replace(/\s+/g, " ").trim().slice(0, 80);
  const summary = String(flags.summary || "").trim();
  if (!title) throw new Error('必须提供 --title "<主题>"');
  if (!summary) throw new Error('必须提供 --summary "<结论与依据>"');
  if (summary.length > MAX_SUMMARY) {
    throw new Error(`--summary 过长（${summary.length} 字符）；上限 ${MAX_SUMMARY}，请先压缩，不自动截断`);
  }
  if (flags.topic && flags.spec) {
    throw new Error("同一事实只能写入一个位置：--topic 或 --spec");
  }
  const target = flags.topic
    ? memoryTarget(root, "research", flags.topic)
    : flags.spec
      ? memoryTarget(root, "spec", flags.spec)
      : "";
  if (target) {
    const body = `> 更新：${today()} · 来源：solmet remember\n\n${summary}`;
    writeText(target, fs.existsSync(target) ? upsertSection(readText(target), title, body) : `# ${title}\n\n${body}\n`);
  }
  const journal = appendJournal(root, { title, summary, target });
  refreshAgents(root);

  if (flags.json) {
    printJson({
      ok: true,
      title,
      journal: relative(root, journal),
      memory: target ? relative(root, target) : "",
    });
    return 0;
  }
  console.log(`已记录（remembered）：${title}`);
  console.log(`日志（journal）：${relative(root, journal)}`);
  console.log(target ? `记忆主题（memory）：${relative(root, target)}` : "记忆主题（memory）：未指定；摘要只写入 journal");
  console.log("记忆目录（catalog）已刷新。");
  return 0;
}
