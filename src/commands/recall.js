import { parseArgs, printJson, projectRoot } from "./common.js";
import { recall } from "../lib/memory.js";

const SOURCES = ["memory", "archive", "all"];

export function runRecall(args) {
  const { positional, flags } = parseArgs(args);
  const root = projectRoot(flags);
  const query = positional.join(" ").trim();
  if (!query) throw new Error('必须提供查询词，例如：solmet recall "关键词" 或 solmet recall \'"精确短语"\'');
  const source = String(flags.source || "memory").toLowerCase();
  if (!SOURCES.includes(source)) throw new Error(`--source 只支持 memory、archive、all：${flags.source}`);
  const limit = Number.parseInt(flags.limit, 10) || 5;
  const maxChars = Number.parseInt(flags["max-chars"], 10) || 300;
  const results = recall(root, query, { source, limit, maxChars });
  const note = "历史记录，需核对代码；代码优先。research/decisions/ 默认不召回。";
  if (flags.json) {
    printJson({ ok: true, query, source, results, note });
    return 0;
  }
  console.log(`召回（recall）：“${query}” · 来源（source）：${source} · 结果（results）：${results.length}`);
  if (!results.length) {
    console.log("未命中（no match）；换关键词、去掉引号或扩大 --source 再试。");
    return 0;
  }
  for (const item of results) {
    console.log("");
    console.log(`- [${item.source}] ${item.title}`);
    console.log(`  路径（path）：${item.path} · 更新（updated）：${String(item.updated_at).slice(0, 10)}`);
    if (item.task) {
      console.log(
        `  任务（task）：${item.task.task} · 状态（status）：${item.task.status} · ` +
          `检查（checks）：${item.task.checks} · 日期（date）：${item.task.date}`
      );
    }
    console.log(`  摘录（excerpt）：${item.snippet}`);
  }
  console.log("");
  console.log(note);
  return 0;
}
