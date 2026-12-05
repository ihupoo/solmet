import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { readConfig } from "./config.js";
import { SOLMET_DIR, TEMPLATE_ROOT } from "./paths.js";
import { ensureDir, nowIso, readJson, readText, relative, writeText } from "./fsx.js";

const MAP_META = /<!--\s*solmet:map\s*([\s\S]*?)-->/;
const SKELETON_START = "<!-- solmet:skeleton:start -->";
const SKELETON_END = "<!-- solmet:skeleton:end -->";
const IGNORED_DIRS = new Set([
  ".git",
  ".svn",
  ".solmet",
  "node_modules",
  "dist",
  "build",
  "out",
  "coverage",
  ".next",
  ".nuxt",
  ".cache",
  ".turbo",
  "target",
  "vendor",
  "tmp",
  "temp",
  "logs",
  ".idea",
  ".vscode",
]);

export function mapFile(root) {
  return path.join(root, SOLMET_DIR, "research", "project-context.md");
}

export function parseMapMeta(text) {
  const match = String(text || "").match(MAP_META);
  if (!match) return null;
  try {
    const value = JSON.parse(match[1].trim());
    return value && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

function mapTemplate(root) {
  const projectTemplate = path.join(root, SOLMET_DIR, "templates", "PROJECT-CONTEXT.md");
  return readText(
    fs.existsSync(projectTemplate)
      ? projectTemplate
      : path.join(TEMPLATE_ROOT, "PROJECT-CONTEXT.md")
  );
}

function gitHead(root) {
  if (!fs.existsSync(path.join(root, ".git"))) return "";
  const result = spawnSync("git", ["rev-parse", "HEAD"], {
    cwd: root,
    encoding: "utf8",
    windowsHide: true,
  });
  return result.status === 0 ? String(result.stdout || "").trim() : "";
}

function metaBlock(meta) {
  return `<!-- solmet:map\n${JSON.stringify(meta, null, 2)}\n-->`;
}

function writeMeta(text, meta) {
  const block = metaBlock(meta);
  if (MAP_META.test(text)) return text.replace(MAP_META, block);
  const title = /^(# [^\n]*\r?\n)/.exec(text);
  if (title) return text.replace(title[0], `${title[0]}\n${block}\n`);
  return `${block}\n\n${text}`;
}

function replaceSkeleton(text, block) {
  const start = text.indexOf(SKELETON_START);
  const end = start >= 0 ? text.indexOf(SKELETON_END, start) : -1;
  if (start >= 0 && end >= 0) {
    return text.slice(0, start) + block + text.slice(end + SKELETON_END.length);
  }
  const facts = text.indexOf("## 当前事实");
  if (facts >= 0) return text.slice(0, facts) + block + "\n\n" + text.slice(facts);
  return `${text.trimEnd()}\n\n${block}\n`;
}

function dirNames(root, base = "", limit = 20) {
  const dir = base ? path.join(root, base) : root;
  try {
    const names = fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !IGNORED_DIRS.has(entry.name))
      .map((entry) => entry.name)
      .sort();
    const visible = names.slice(0, limit);
    if (names.length > limit) visible.push(`… +${names.length - limit}`);
    return visible;
  } catch {
    return [];
  }
}

function formatDirs(names) {
  if (!names.length) return "未检测到";
  return names
    .map((name) => (name.startsWith("…") ? name : `\`${name}/\``))
    .join("、");
}

function formatFiles(names) {
  if (!names.length) return "未检测到";
  return names.map((name) => `\`${name}\``).join("、");
}

function entryCandidates(root) {
  const files = [
    "src/index.ts",
    "src/index.tsx",
    "src/index.js",
    "src/index.jsx",
    "src/main.ts",
    "src/main.tsx",
    "src/main.js",
    "src/main.jsx",
    "src/App.tsx",
    "src/App.jsx",
    "src/App.vue",
    "index.js",
    "main.js",
    "app.js",
    "server.js",
  ].filter((name) => fs.existsSync(path.join(root, name)));
  try {
    const binDir = path.join(root, "bin");
    if (fs.existsSync(binDir) && fs.statSync(binDir).isDirectory()) {
      for (const entry of fs.readdirSync(binDir, { withFileTypes: true })) {
        if (entry.isFile() && /\.(?:js|ts|mjs|cjs)$/.test(entry.name)) {
          files.push(`bin/${entry.name}`);
        }
      }
    }
  } catch {
    // best-effort skeleton
  }
  return [...new Set(files)].slice(0, 8);
}

function testLocations(root) {
  return ["test", "tests", "__tests__"].filter((name) => {
    const dir = path.join(root, name);
    return fs.existsSync(dir) && fs.statSync(dir).isDirectory();
  });
}

function techStack(pkg) {
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  const known = [
    ["react", "React"],
    ["vue", "Vue"],
    ["next", "Next.js"],
    ["nuxt", "Nuxt"],
    ["svelte", "Svelte"],
    ["vite", "Vite"],
    ["express", "Express"],
    ["@nestjs/core", "NestJS"],
    ["typescript", "TypeScript"],
  ];
  return known.filter(([name]) => deps[name]).map(([, label]) => label);
}

export function buildSkeleton(root, config = readConfig(root)) {
  const pkg = readJson(path.join(root, "package.json"), {});
  const commands = Object.entries(config.commands || {})
    .filter(([, value]) => String(value || "").trim())
    .map(([name, value]) => `${name}=\`${value}\``)
    .join("; ");
  const stack = techStack(pkg);
  const lines = [
    `- 项目：\`${pkg.name || path.basename(root)}\` · 包管理：${config.package_manager || "未检测"} · VCS：${config.vcs || "none"}`,
    ...(stack.length ? [`- 技术栈：${stack.join("、")}`] : []),
    `- 命令：${commands || "未配置"}`,
    `- 顶层目录：${formatDirs(dirNames(root, "", 20))}`,
  ];
  for (const base of ["src", "app"]) {
    const dir = path.join(root, base);
    if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
      lines.push(`- ${base} 子目录：${formatDirs(dirNames(root, base, 12))}`);
    }
  }
  lines.push(`- 入口候选：${formatFiles(entryCandidates(root))}`);
  lines.push(`- 测试位置：${formatDirs(testLocations(root))}`);
  return lines.join("\n");
}

export function createMap(root) {
  const file = mapFile(root);
  if (fs.existsSync(file)) return { path: file, created: false };
  const meta = {
    source_commit: gitHead(root),
    updated_at: nowIso(),
    scope: [],
    confidence: "unknown",
    unknowns: ["尚未探索"],
  };
  const text = writeMeta(mapTemplate(root), meta);
  ensureDir(path.dirname(file));
  writeText(file, text);
  return { path: file, created: true };
}

export function writeSkeleton(root) {
  const config = readConfig(root);
  const file = mapFile(root);
  const existed = fs.existsSync(file);
  let text = existed ? readText(file) : mapTemplate(root);
  const parsed = parseMapMeta(text);
  const meta = parsed && typeof parsed === "object" ? parsed : {};
  const unknowns = Array.isArray(meta.unknowns) ? meta.unknowns : [];
  const nextMeta = {
    source_commit: meta.source_commit || gitHead(root),
    updated_at: nowIso(),
    scope: Array.isArray(meta.scope) ? meta.scope : [],
    confidence: meta.confidence && meta.confidence !== "unknown" ? meta.confidence : "low",
    unknowns:
      unknowns.length && unknowns[0] !== "尚未探索"
        ? unknowns
        : ["语义关系与不变量尚未探索"],
  };
  const block = `${SKELETON_START}\n## 结构骨架（自动生成，可选）\n\n${buildSkeleton(root, config)}\n${SKELETON_END}`;
  text = writeMeta(replaceSkeleton(text, block), nextMeta);
  ensureDir(path.dirname(file));
  writeText(file, text);
  return { path: file, created: !existed };
}

export function mapStatus(root) {
  const file = mapFile(root);
  if (!fs.existsSync(file)) {
    return {
      exists: false,
      path: relative(root, file),
      guidance: "默认不预生成；需要时运行 solmet map --init，大仓库可加 --skeleton。",
    };
  }
  const text = readText(file);
  const meta = parseMapMeta(text);
  const head = gitHead(root);
  return {
    exists: true,
    path: relative(root, file),
    bytes: Buffer.byteLength(text, "utf8"),
    meta,
    head,
    changed_since_map: Boolean(meta?.source_commit && head && meta.source_commit !== head),
    skeleton: text.includes(SKELETON_START) && !/尚未生成/.test(text),
    guidance: "仅在跨模块任务按需读取相关段落；使用前核对代码。",
  };
}
