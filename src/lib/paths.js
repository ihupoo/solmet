import path from "node:path";
import { fileURLToPath } from "node:url";

export const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const TEMPLATE_ROOT = path.join(PACKAGE_ROOT, "templates");
export const SKILL_ROOT = path.join(PACKAGE_ROOT, "skills");
export const SOLMET_DIR = ".solmet";
export const TASKS_DIR = "tasks";
export const ACTIVE_DIR = "active";
export const ARCHIVE_DIR = "archive";
