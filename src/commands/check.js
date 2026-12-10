import fs from "node:fs";
import path from "node:path";
import { loadTask, parseArgs, printJson } from "./common.js";
import { classifyCheck, collectProvenance, runChecks, writeBaseline, writeChanges } from "../lib/check.js";
import { writeTask } from "../lib/task.js";
import { checkBi, checkResultBi, classificationBi } from "../lib/labels.js";

function isToolState(file) {
  return /(^|\/)\.solmet(\/|$)/.test(String(file).replaceAll("\\", "/"));
}

function recordBaseline(projectRoot, config, task, flags) {
  const names = Object.keys(config.commands || {})
    .filter((name) => String(config.commands[name] || "").trim());
  const { results, file } = writeBaseline(projectRoot, config, task, names);
  const evidence = path.relative(projectRoot, file).replaceAll(path.sep, "/");
  if (flags.json) {
    printJson({ ok: true, baseline_recorded: true, baseline: evidence, checks: results, status: task.meta.status });
    return 0;
  }
  for (const result of results) {
    const level = result.exit_code === 0 ? "PASS" : "WARN";
    console.log(`[${level}] 基线（baseline）${checkBi(result.name)}：exit ${result.exit_code}（只记录，不阻塞）`);
    console.log(`       日志（log）：${result.log}`);
  }
  console.log(`基线已记录（baseline recorded）：${evidence}；本次不评分，任务状态不变。`);
  console.log("下一步（Next action）：按规格实现；完成后再次运行 `solmet check` 进行验收检查。");
  return 0;
}

export async function runCheck(args) {
  const { flags } = parseArgs(args);
  const { root, config, task } = loadTask(flags);
  const meta = task.meta;
  if (meta.status === "archived") throw new Error("任务已归档（archived），不能再检查");
  if (meta.gates?.spec?.status !== "approved") {
    throw new Error("规格门禁（spec）尚未通过；先确认 PRD，再写代码");
  }
  const projectRoot = meta.project_root || root;
  const firstCheck = !Array.isArray(meta.checks) || meta.checks.length === 0;
  if (firstCheck && !meta.baseline) {
    const probe = collectProvenance(projectRoot, config);
    const external = (probe.changed_files || []).filter((file) => !isToolState(file));
    if (["git", "svn"].includes(probe.vcs) && external.length === 0) {
      return recordBaseline(projectRoot, config, task, flags);
    }
  }
  if (meta.gates?.verified?.status === "approved") {
    meta.gates.verified = { status: "pending" };
  }
  const results = runChecks(projectRoot, config, task.dir);
  const provenance = collectProvenance(projectRoot, config);
  const checks = results.map((result) => ({
    ...result,
    classification: classifyCheck(result, meta.baseline, provenance),
    provenance,
  }));
  meta.checks = checks;
  const allPassed = checks.length > 0 && checks.every((check) => check.exit_code === 0);
  const blocking = checks.filter((check) => (
    check.exit_code !== 0 && !["pre-existing", "unrelated"].includes(check.classification)
  ));
  const canVerify = blocking.length === 0;
  meta.status = canVerify ? "verifying" : "implementing";
  writeTask(task, meta, task.body);
  let changes = "";
  if (canVerify) {
    changes = writeChanges(task);
  } else {
    const staleChanges = path.join(task.dir, meta.artifacts?.changes || "CHANGES.md");
    if (fs.existsSync(staleChanges)) fs.unlinkSync(staleChanges);
  }
  if (flags.json) {
    printJson({
      ok: canVerify,
      baseline_recorded: false,
      all_passed: allPassed,
      blocking: blocking.map((check) => check.name),
      checks,
      changes,
      status: meta.status,
    });
    return canVerify ? 0 : 1;
  }
  for (const result of checks) {
    const suffix = result.exit_code === 0 ? "" : `（${classificationBi(result.classification)}）`;
    console.log(`[${checkResultBi(result.exit_code)}] ${checkBi(result.name)}：\`${result.command}\`${suffix}`);
    console.log(`       日志（log）：${result.log}`);
    if (result.exit_code !== 0 && result.stderr_tail) console.log(result.stderr_tail);
  }
  if (!meta.baseline && checks.some((check) => check.exit_code !== 0)) {
    console.log("提示（note）：本任务没有基线（baseline）；失败只能按改动文件启发式分类。基线只在任务首次检查且工作区无改动（需配置 git/svn）时自动记录。");
  }
  if (canVerify) {
    if (allPassed) {
      console.log(`检查全部通过（all checks passed）；变更说明（CHANGES）：${changes}`);
    } else {
      console.log(`没有本次引入的失败（no new failures）；既有/无关失败（pre-existing/unrelated）需要在验收时记录例外。变更说明（CHANGES）：${changes}`);
    }
    const allow = allPassed ? "" : " --allow-pre-existing";
    console.log(`下一步技能（Next skill）：检查与验收（\`solmet skill check\`）。`);
    console.log(`下一步（Next action）：按 PRD 的人工验收清单核对；确认后记录验收门禁（\`solmet gate verified --approve [--app-url <URL>]${allow} --confirmation "<原话>"\`）。`);
    return 0;
  }
  console.log(`检查未通过（checks failed）；本次引入失败（blocking）：${blocking.map((check) => check.name).join("、")}；修复后重跑检查（\`solmet check\`）。不要放宽断言或删除验收项。`);
  return 1;
}
