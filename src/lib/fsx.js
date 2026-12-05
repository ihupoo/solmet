import fs from "node:fs";
import path from "node:path";

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

export function readText(file, fallback = "") {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return fallback;
  }
}

export function writeText(file, text) {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, text, "utf8");
}

export function writeIfMissing(file, text) {
  if (!fs.existsSync(file)) {
    writeText(file, text);
    return true;
  }
  return false;
}

export function readJson(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

export function writeJson(file, value) {
  writeText(file, JSON.stringify(value, null, 2) + "\n");
}

export function copyDirIfMissing(source, target) {
  const exists = fs.existsSync(target);
  if (exists && fs.readdirSync(target).length > 0) return false;
  fs.cpSync(source, target, { recursive: true });
  return true;
}

export function listDirs(dir) {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(dir, entry.name));
  } catch {
    return [];
  }
}

export function listFiles(dir, extension = "") {
  try {
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(extension))
      .map((entry) => path.join(dir, entry.name));
  } catch {
    return [];
  }
}

export function listFilesDeep(dir, extension = "") {
  const files = [];
  const walk = (current) => {
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith(extension)) files.push(full);
    }
  };
  walk(dir);
  return files;
}

export function moveDir(source, target) {
  ensureDir(path.dirname(target));
  fs.renameSync(source, target);
}

export function nowIso() {
  return new Date().toISOString();
}

export function today() {
  return new Date().toISOString().slice(0, 10);
}

export function stamp() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

export function relative(root, file) {
  return path.relative(root, file).replaceAll(path.sep, "/");
}

export function resolveInside(root, value) {
  const resolved = path.resolve(root, value);
  const prefix = path.resolve(root) + path.sep;
  if (resolved !== path.resolve(root) && !resolved.startsWith(prefix)) {
    throw new Error(`路径越界：${value}`);
  }
  return resolved;
}
