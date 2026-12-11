import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadTask, parseArgs, printJson } from "./common.js";
import { validateDocs, writeChanges } from "../lib/check.js";
import { sha256File, sha256Text, writeTask } from "../lib/task.js";
import { gateBi } from "../lib/labels.js";
import { readText } from "../lib/fsx.js";
import { shortTitle } from "../lib/title.js";
import { writeIndex } from "../lib/memory.js";

function defaultBy() {
  try {
    return os.userInfo().username || "user";
  } catch {
    return "user";
  }
}

function humanBy(flags) {
  return String(flags.by || defaultBy()).trim() || "user";
}

function requireConfirmation(flags) {
  if (!flags.confirmation) {
    throw new Error("批准需要 --confirmation <用户原话>（例如：solmet gate verified --approve --confirmation \"验收通过\"）");
  }
}

export function runGate(args) {
  const { positional, flags } = parseArgs(args);
  const name = positional[0];
  if (!["spec", "verified"].includes(name)) {
    throw new Error("门禁名称必须是 spec 或 verified（规格门禁 / 验收门禁）");
  }
  if (!flags.approve && !flags.reject) {
    throw new Error("需要 --approve 或 --reject（例如：solmet gate verified --approve --confirmation \"验收通过\"）");
  }
  const { task } = loadTask(flags);
  const meta = task.meta;
  const by = humanBy(flags);

  if (flags.reject) {
    if (!flags.reason) throw new Error("驳回需要 --reason");
    meta.gates[name] = {
      status: "rejected",
      by,
      at: new Date().toISOString(),
      reason: flags.reason,
    };
    if (name === "spec") {
      meta.status = "draft";
      meta.gates.verified = { status: "pending" };
    } else {
      meta.status = "implementing";
      meta.gates.verified = { status: "pending" };
    }
    writeTask(task, meta, task.body);
    if (flags.json) {
      printJson({ ok: true, gate: name, status: "rejected" });
      return 0;
    }
    console.log(`已驳回${gateBi(name)}（rejected）：${flags.reason}`);
    return 0;
  }

  requireConfirmation(flags);
  const now = new Date().toISOString();

  if (name === "spec") {
    const errors = validateDocs(task);
    if (errors.length) throw new Error(errors.join("\n"));
    const prd = path.join(task.dir, meta.artifacts?.prd || "PRD.md");
    const heading = shortTitle(meta, readText(prd));
    if (heading && heading !== meta.title) meta.title = heading;
    meta.gates.spec = {
      status: "approved",
      by,
      at: now,
      confirmation: flags.confirmation,
      prd_sha256: sha256File(prd),
    };
    meta.spec_sha256 = meta.gates.spec.prd_sha256;
    meta.gates.verified = { status: "pending" };
    meta.checks = [];
    const staleChanges = path.join(task.dir, meta.artifacts?.changes || "CHANGES.md");
    if (fs.existsSync(staleChanges)) fs.unlinkSync(staleChanges);
    meta.status = "spec-ready";
  } else {
    if (meta.gates?.spec?.status !== "approved") {
      throw new Error("规格门禁（spec）尚未通过；先确认 PRD");
    }
    if (!meta.checks?.length) throw new Error("没有检查记录（checks）；先运行检查（solmet check）");
    const failed = meta.checks.filter((check) => check.exit_code !== 0);
    const blocking = failed.filter((check) => !["pre-existing", "unrelated"].includes(check.classification));
    if (blocking.length) {
      throw new Error(`仍有本次引入的检查失败（blocking）：${blocking.map((check) => check.name).join(", ")}；修复后再验收`);
    }
    if (failed.length && !flags["allow-pre-existing"]) {
      throw new Error(`存在既有/无关失败（pre-existing/unrelated）：${failed.map((check) => check.name).join(", ")}；确认例外后加 --allow-pre-existing 重新验收`);
    }
    const appUrl = String(flags["app-url"] || "").trim();
    if (appUrl) {
      let parsed;
      try {
        parsed = new URL(appUrl);
      } catch {
        throw new Error("--app-url 必须是 http(s) 地址");
      }
      if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) {
        throw new Error("--app-url 必须是不含账号密码的 http(s) 地址");
      }
    }
    const prd = path.join(task.dir, meta.artifacts?.prd || "PRD.md");
    const changes = path.join(task.dir, meta.artifacts?.changes || "CHANGES.md");
    meta.exceptions = failed.map((check) => {
      const baseline = (meta.baseline?.commands || []).find((item) => item.name === check.name);
      return {
        name: check.name,
        classification: check.classification || "unknown",
        signature: baseline?.signature || "",
        reason: "用户确认的既有/无关失败（pre-existing/unrelated）",
        by,
        at: now,
      };
    });
    meta.gates.verified = {
      status: "approved",
      by,
      at: now,
      confirmation: flags.confirmation,
      app_url: appUrl,
      prd_sha256: sha256File(prd),
      checks_sha256: sha256Text(JSON.stringify(meta.checks)),
      exceptions: meta.exceptions,
    };
    meta.status = "verified";
    writeChanges(task);
    meta.gates.verified.changes_sha256 = sha256File(changes);
  }

  writeTask(task, meta, task.body);
  if (meta.project_root) writeIndex(meta.project_root);
  if (flags.json) {
    printJson({ ok: true, gate: name, status: "approved", task: task.dir });
    return 0;
  }
  console.log(`已记录${gateBi(name)}批准（approved）（${by}）。`);
  if (meta.exceptions?.length) {
    console.log(`已记录例外（exceptions）：${meta.exceptions.map((item) => `${item.name}（${item.classification}）`).join("、")}`);
  }
  console.log(`下一步（Next action）：${name === "spec" ? "实现代码并运行检查（`solmet check`）" : "归档（`solmet archive`）"}`);
  return 0;
}
