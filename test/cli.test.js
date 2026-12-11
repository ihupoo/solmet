import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BIN = path.join(ROOT, "bin", "solmet.js");
const TEMP_DIRS = [];

after(() => {
  for (const dir of TEMP_DIRS) {
    try {
      fs.rmSync(dir, { recursive: true, force: true });
    } catch {
      // best-effort cleanup
    }
  }
});

function project() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "solmet-"));
  TEMP_DIRS.push(dir);
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify({
      name: "fixture",
      private: true,
      scripts: {
        build: 'node -e "process.exit(0)"',
        typecheck: 'node -e "process.exit(0)"',
        lint: 'node -e "process.exit(0)"',
        test: 'node -e "process.exit(0)"',
      },
    }, null, 2)
  );
  return dir;
}

function emptyDir(prefix = "solmet-empty-") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  TEMP_DIRS.push(dir);
  return dir;
}

function childProject(parent) {
  const cwd = path.join(parent, "source");
  fs.mkdirSync(cwd, { recursive: true });
  fs.writeFileSync(
    path.join(cwd, "package.json"),
    JSON.stringify({ name: "fixture", private: true, scripts: { build: 'node -e "process.exit(0)"' } }, null, 2)
  );
  return cwd;
}

const HAS_GIT = spawnSync("git", ["--version"], { encoding: "utf8", windowsHide: true }).status === 0;

function gitProject() {
  const cwd = project();
  assert.equal(spawnSync("git", ["init"], { cwd, encoding: "utf8", windowsHide: true }).status, 0);
  return cwd;
}

function gitCommit(cwd, message) {
  assert.equal(spawnSync("git", ["add", "-A"], { cwd, encoding: "utf8", windowsHide: true }).status, 0);
  const commit = spawnSync(
    "git",
    ["-c", "user.name=test", "-c", "user.email=test@example.com", "commit", "-m", message],
    { cwd, encoding: "utf8", windowsHide: true }
  );
  assert.equal(commit.status, 0, commit.stderr);
}

function run(cwd, args) {
  const result = spawnSync(process.execPath, [BIN, ...args], {
    cwd,
    encoding: "utf8",
    env: { ...process.env },
  });
  return { ...result, status: result.status ?? 0 };
}

function json(result) {
  try {
    return JSON.parse(result.stdout);
  } catch {
    throw new Error(`stdout 不是 JSON：${result.stdout}\n${result.stderr}`);
  }
}

function activeTask(projectRoot) {
  const dir = path.join(projectRoot, ".solmet", "tasks", "active");
  const entries = fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isDirectory());
  assert.equal(entries.length, 1, `expected one active task, got ${entries.length}`);
  return path.join(dir, entries[0].name);
}

const PRD_BODY = `# PRD

## 问题

当前记录列表只能按状态筛选，使用者无法按编号或名称快速定位记录。逐页翻找效率低且容易遗漏。这个改动要解决的是定位效率问题，不是改变记录数据本身。

## 方案

在列表筛选栏增加关键词输入框，使用者输入编号或名称后点击查询，只显示匹配记录；清空关键词后恢复全部列表；关键词与状态筛选可以组合使用。复用现有列表查询入口，不新增后端接口。

## 用户故事

1. 作为使用者，我希望输入编号后只看到匹配记录，以便快速定位目标记录。
2. 作为使用者，我希望清空关键词后恢复全部列表，以便继续浏览。

## 实现决策

- 复用现有列表查询入口和分页逻辑。
- 关键词在提交查询时生效，不做输入即搜。

## 测试决策（含 seam）

- seam：列表页面的查询入口，复用现有列表测试 seam。
- 只验证用户可见结果，不验证具体请求实现。

## 人工验收

1. 打开记录列表，输入编号后查询，只显示匹配记录。
2. 清空关键词后查询，恢复全部记录。
3. 同时选择状态和关键词，结果同时满足两个条件。

## 非目标

- 不做搜索联想和后端索引优化。
- 不改记录详情页和记录数据结构。
`;

const SHORT_PRD = `# PRD · 修正按钮文案

## 问题

保存按钮的文案与实际行为不一致，使用者会误以为只保存不关闭。

## 方案

按钮文案改为“保存并关闭”，保存行为不变。

## 人工验收

1. 打开详情页，按钮显示“保存并关闭”。

## 非目标

- 不改变保存逻辑和关闭时机。
`;

function fillPrd(taskDir, body = PRD_BODY) {
  fs.writeFileSync(path.join(taskDir, "PRD.md"), body, "utf8");
}

function writeArchivedTask(cwd, meta, body) {
  const dir = path.join(cwd, ".solmet", "tasks", "archive", meta.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "TASK.md"),
    `${body.trim()}\n\n<!-- solmet\n${JSON.stringify(meta, null, 2)}\n-->\n`,
    "utf8"
  );
  return dir;
}

function prdWithoutAcceptance() {
  return PRD_BODY.replace(/## 人工验收[\s\S]*?## 非目标/, "## 非目标");
}

function setup(extra = []) {
  const cwd = project();
  const init = run(cwd, ["init", "--agent", "qoder", ...extra]);
  assert.equal(init.status, 0, init.stderr);
  return cwd;
}

function startTask(cwd, request = "记录列表增加关键词筛选") {
  const started = run(cwd, ["start", request]);
  assert.equal(started.status, 0, started.stderr);
  return activeTask(cwd);
}

test("init creates memory, agent block and router without copying package assets", () => {
  const cwd = setup();
  assert.ok(fs.existsSync(path.join(cwd, ".solmet", "config.json")));
  assert.ok(fs.existsSync(path.join(cwd, ".solmet", "tasks", "INDEX.md")));
  assert.equal(fs.existsSync(path.join(cwd, ".solmet", "spec", "index.md")), false);
  assert.equal(fs.existsSync(path.join(cwd, ".solmet", "research", "README.md")), false);
  assert.equal(fs.existsSync(path.join(cwd, ".solmet", "journal", "README.md")), false);
  assert.equal(fs.existsSync(path.join(cwd, ".solmet", "skills")), false);
  assert.equal(fs.existsSync(path.join(cwd, ".solmet", "templates")), false);
  assert.equal(fs.existsSync(path.join(cwd, ".solmet", "research", "project-context.md")), false);

  const agents = fs.readFileSync(path.join(cwd, "AGENTS.md"), "utf8");
  assert.match(agents, /solmet:start/);
  assert.match(agents, /solmet skill/);
  assert.match(agents, /npm run build/);
  assert.match(agents, /纯咨询/);
  assert.match(agents, /trivial/);
  assert.match(agents, /≤2 个文件/);
  assert.match(agents, /≤30 行/);
  assert.match(agents, /solmet remember/);
  assert.match(agents, /确定要改的，仍必须 start/);
  assert.match(agents, /跳过本轮/);
  assert.match(agents, /并入进行中任务/);
  assert.match(agents, /同一轮依次运行/);
  assert.match(agents, /直做/);
  assert.match(agents, /不得自行进入/);

  const routerFile = path.join(cwd, ".qoder", "skills", "solmet", "SKILL.md");
  assert.ok(fs.existsSync(routerFile));
  const router = fs.readFileSync(routerFile, "utf8");
  assert.match(router, /^---\nname: solmet\n/);
  assert.match(router, /generated by solmet router-schema \d+/);
  assert.match(router, /solmet brief/);
  assert.match(router, /Next skill/);
  assert.match(router, /咨询/);
  assert.match(router, /trivial/);
  assert.match(router, /≤30 行/);
  assert.match(router, /不要问是否建任务/);
  assert.match(router, /并入现有任务/);
  assert.match(router, /同轮完成/);
  assert.match(router, /直做/);
  assert.match(router, /不得自行进入/);

  const config = JSON.parse(fs.readFileSync(path.join(cwd, ".solmet", "config.json"), "utf8"));
  assert.equal(config.product, "solmet");
  assert.equal(config.package_manager, "npm");
  assert.match(config.commands.build, /npm run build/);
  assert.deepEqual(Object.keys(config.commands).sort(), ["build", "lint", "test", "typecheck"]);

  for (const name of ["start", "grill", "spec", "implement", "check", "archive", "map", "memory-recording"]) {
    const skill = run(cwd, ["skill", name]);
    assert.equal(skill.status, 0, `${name}: ${skill.stderr}`);
    assert.match(skill.stdout, /^---\nname: solmet-/);
  }
});

test("init refreshes the Qoder router and does not duplicate the agent block", () => {
  const cwd = setup();
  const routerFile = path.join(cwd, ".qoder", "skills", "solmet", "SKILL.md");
  const original = fs.readFileSync(routerFile, "utf8");
  fs.writeFileSync(routerFile, "hand edited\n", "utf8");
  assert.equal(run(cwd, ["init", "--json"]).status, 0);
  assert.equal(fs.readFileSync(routerFile, "utf8"), original);
  const agents = fs.readFileSync(path.join(cwd, "AGENTS.md"), "utf8");
  assert.equal(agents.split("<!-- solmet:start -->").length - 1, 1);
});

test("doctor warns when the Qoder router is missing or stale", () => {
  const cwd = setup();
  const routerFile = path.join(cwd, ".qoder", "skills", "solmet", "SKILL.md");
  assert.equal(json(run(cwd, ["doctor", "--json"])).ok, true);

  fs.rmSync(routerFile);
  const missing = json(run(cwd, ["doctor", "--json"]));
  assert.equal(missing.ok, true);
  assert.ok(missing.rows.some((row) => row.level === "WARN" && /路由技能/.test(row.message)));

  assert.equal(run(cwd, ["init", "--json"]).status, 0);
  fs.writeFileSync(
    routerFile,
    fs.readFileSync(routerFile, "utf8").replace(/router-schema \S+;/, "router-schema 0;"),
    "utf8"
  );
  const stale = json(run(cwd, ["doctor", "--json"]));
  assert.ok(stale.rows.some((row) => row.level === "WARN" && /不一致/.test(row.message)));

  assert.equal(run(cwd, ["init", "--json"]).status, 0);
  const healthy = json(run(cwd, ["doctor", "--json"]));
  assert.ok(healthy.rows.some((row) => row.level === "PASS" && /Qoder 路由技能/.test(row.message)));
});

test("non-Qoder agent keeps AGENTS.md only", () => {
  const cwd = project();
  const init = run(cwd, ["init", "--agent", "claude", "--json"]);
  assert.equal(init.status, 0, init.stderr);
  assert.equal(json(init).router, "");
  assert.equal(fs.existsSync(path.join(cwd, ".qoder", "skills", "solmet", "SKILL.md")), false);
  assert.equal(fs.existsSync(path.join(cwd, "CLAUDE.md")), false);
  assert.equal(fs.existsSync(path.join(cwd, ".cursor")), false);
  assert.equal(fs.existsSync(path.join(cwd, ".windsurf")), false);
  const doctor = json(run(cwd, ["doctor", "--json"]));
  assert.ok(doctor.rows.some((row) => row.level === "PASS" && /agent=claude/.test(row.message)));
});

test("init finds a VCS working copy in a parent directory and keeps it read-only", () => {
  const parent = emptyDir();
  fs.mkdirSync(path.join(parent, ".svn"));
  const cwd = childProject(parent);
  const init = json(run(cwd, ["init", "--agent", "qoder", "--json"]));
  assert.equal(init.vcs, "svn");
  assert.equal(init.vcs_root, parent);
  const config = JSON.parse(fs.readFileSync(path.join(cwd, ".solmet", "config.json"), "utf8"));
  assert.equal(config.vcs, "svn");
  assert.equal(config.vcs_root, parent);
});

test("init --vcs overrides detection, rejects unknown values and warns on none", () => {
  const cwd = project();
  const overridden = json(run(cwd, ["init", "--agent", "qoder", "--vcs", "svn", "--json"]));
  assert.equal(overridden.vcs, "svn");
  const config = JSON.parse(fs.readFileSync(path.join(cwd, ".solmet", "config.json"), "utf8"));
  assert.equal(config.vcs, "svn");

  const rejected = run(cwd, ["init", "--vcs", "hg"]);
  assert.equal(rejected.status, 1);
  assert.match(rejected.stderr, /--vcs/);

  const cleared = json(run(cwd, ["init", "--vcs", "none", "--json"]));
  assert.equal(cleared.vcs, "none");
  assert.ok(cleared.warnings.some((warning) => /不影响使用/.test(warning)));
});

test("doctor resolves a git working copy whose root is above the project", { skip: HAS_GIT ? false : "git 不可用" }, () => {
  const parent = emptyDir();
  assert.equal(spawnSync("git", ["init"], { cwd: parent, encoding: "utf8", windowsHide: true }).status, 0);
  const cwd = childProject(parent);
  const init = json(run(cwd, ["init", "--agent", "qoder", "--json"]));
  assert.equal(init.vcs, "git");
  const doctor = json(run(cwd, ["doctor", "--json"]));
  assert.equal(doctor.ok, true);
  assert.ok(doctor.rows.some((row) => row.level === "PASS" && /git 仓库/.test(row.message)));
});

test("doctor warns when the configured VCS is not a real working copy", () => {
  const parent = emptyDir();
  fs.mkdirSync(path.join(parent, ".svn"));
  const cwd = childProject(parent);
  assert.equal(run(cwd, ["init", "--agent", "qoder", "--json"]).status, 0);
  const doctor = json(run(cwd, ["doctor", "--json"]));
  assert.ok(doctor.rows.some((row) => row.level === "WARN" && /不是 svn 工作副本/.test(row.message)));
});

test("project map is lazy and brief only points to it when present", () => {
  const cwd = setup();
  const mapFile = path.join(cwd, ".solmet", "research", "project-context.md");
  const missing = json(run(cwd, ["map", "--json"]));
  assert.equal(missing.exists, false);
  assert.match(missing.guidance, /默认不预生成/);

  startTask(cwd);
  const before = run(cwd, ["brief"]);
  assert.equal(before.status, 0, before.stderr);
  assert.doesNotMatch(before.stdout, /项目地图/);

  const created = json(run(cwd, ["map", "--init", "--json"]));
  assert.equal(created.created, true);
  assert.equal(created.exists, true);
  assert.ok(fs.existsSync(mapFile));
  const text = fs.readFileSync(mapFile, "utf8");
  assert.match(text, /solmet:map/);
  assert.match(text, /尚未生成/);

  const again = json(run(cwd, ["map", "--init", "--json"]));
  assert.equal(again.created, false);

  fs.appendFileSync(mapFile, "\nMAP_ONLY_CONTEXT\n", "utf8");
  const after = run(cwd, ["brief"]);
  assert.equal(after.status, 0, after.stderr);
  assert.match(after.stdout, /项目地图/);
  assert.doesNotMatch(after.stdout, /MAP_ONLY_CONTEXT/);
  assert.ok(Buffer.byteLength(after.stdout, "utf8") < 2048);
});

test("init writes a small generated memory catalog and skips rejected options", () => {
  const cwd = setup();
  fs.writeFileSync(
    path.join(cwd, ".solmet", "spec", "notifications.md"),
    "# 通知回调约定\n\n生产回调地址是 pg-stg-07.internal，超时 30 秒。\n",
    "utf8"
  );
  const decisions = path.join(cwd, ".solmet", "research", "decisions");
  fs.mkdirSync(decisions, { recursive: true });
  fs.writeFileSync(
    path.join(decisions, "old-option.md"),
    "# 旧回调方案\n\nREJECTED_ONLY_CONTEXT 旧地址 pg-stg-01.internal。\n",
    "utf8"
  );

  const init = run(cwd, ["init"]);
  assert.equal(init.status, 0, init.stderr);
  const agents = fs.readFileSync(path.join(cwd, "AGENTS.md"), "utf8");
  assert.match(agents, /## 记忆目录/);
  assert.match(agents, /通知回调约定/);
  assert.match(agents, /pg-stg-07\.internal/);
  assert.match(agents, /\.solmet\/spec\/notifications\.md/);
  assert.doesNotMatch(agents, /REJECTED_ONLY_CONTEXT/);
  const catalog = agents.slice(
    agents.indexOf("<!-- solmet:catalog:start -->"),
    agents.indexOf("<!-- solmet:catalog:end -->")
  );
  assert.ok(Buffer.byteLength(catalog, "utf8") <= 1536);
});

test("recall matches exact phrases and returns the current value after a replacement", () => {
  const cwd = setup();
  const spec = path.join(cwd, ".solmet", "spec");
  const callback = path.join(spec, "callback.md");
  fs.writeFileSync(callback, "# 回调地址\n\n生产回调地址是 pg-stg-07.internal。\n", "utf8");
  fs.writeFileSync(path.join(spec, "other.md"), "# 测试地址\n\n测试回调地址是 pg-stg-08.internal。\n", "utf8");
  const decisions = path.join(cwd, ".solmet", "research", "decisions");
  fs.mkdirSync(decisions, { recursive: true });
  fs.writeFileSync(path.join(decisions, "old.md"), "# 旧地址\n\nREJECTED 旧地址 pg-stg-07.internal。\n", "utf8");

  const hit = json(run(cwd, ["recall", '"pg-stg-07.internal"', "--json"]));
  assert.equal(hit.results.length, 1);
  assert.equal(hit.results[0].path, ".solmet/spec/callback.md");
  assert.match(hit.note, /代码优先/);

  fs.writeFileSync(callback, "# 回调地址\n\n生产回调地址是 pg-stg-09.internal。\n", "utf8");
  const stale = json(run(cwd, ["recall", '"pg-stg-07.internal"', "--json"]));
  assert.equal(stale.results.length, 0);
  const current = json(run(cwd, ["recall", '"pg-stg-09.internal"', "--json"]));
  assert.equal(current.results.length, 1);
  assert.doesNotMatch(JSON.stringify(current.results), /pg-stg-07/);
});

test("recall reads archived task metadata and journals only on demand", () => {
  const cwd = setup();
  const meta = {
    schema: 1,
    id: "2026-01-02-rate-limit-cleanup",
    title: "限流记录清理",
    request: "清理限流记录",
    status: "archived",
    created_at: "2026-01-02T03:04:05.000Z",
    updated_at: "2026-01-03T04:05:06.000Z",
    artifacts: { prd: "PRD.md", notes: "NOTES.md", changes: "CHANGES.md" },
    gates: { spec: { status: "approved" }, verified: { status: "approved" } },
    checks: [
      { name: "build", exit_code: 0 },
      { name: "test", exit_code: 1 },
    ],
  };
  const archived = writeArchivedTask(cwd, meta, "# 限流记录清理\n\n旧任务的解决方式：按天分批删除。\n");
  fs.writeFileSync(
    path.join(archived, "PRD.md"),
    "# PRD · 限流记录清理\n\n## 问题\n\n限流记录过期后占用空间。\n",
    "utf8"
  );

  const hit = json(run(cwd, ["recall", "限流记录", "--source", "archive", "--json"]));
  assert.ok(hit.results.length >= 1);
  const taskHit = hit.results.find((item) => item.task);
  assert.ok(taskHit);
  assert.equal(taskHit.task.status, "archived");
  assert.equal(taskHit.task.checks, "1/2 passed");
  assert.equal(taskHit.task.date, "2026-01-02");
  assert.match(taskHit.task.task, /tasks\/archive/);

  fs.writeFileSync(
    path.join(cwd, ".solmet", "journal", "2026-01-04.md"),
    "# 2026-01-04\n\nJOURNAL_ONLY_TOKEN 调试结论：重试两次。\n",
    "utf8"
  );
  const hidden = json(run(cwd, ["recall", "JOURNAL_ONLY_TOKEN", "--json"]));
  assert.equal(hidden.results.length, 0);
  const all = json(run(cwd, ["recall", "JOURNAL_ONLY_TOKEN", "--source", "all", "--json"]));
  assert.equal(all.results.length, 1);
  assert.equal(all.results[0].source, "journal");
});

test("doctor warns about oversized memory topics and catalog", () => {
  const cwd = setup();
  fs.writeFileSync(
    path.join(cwd, ".solmet", "spec", "huge.md"),
    `# 大主题\n\n${"x".repeat(4200)}\n`,
    "utf8"
  );
  const agentsFile = path.join(cwd, "AGENTS.md");
  fs.writeFileSync(
    agentsFile,
    fs.readFileSync(agentsFile, "utf8").replace(
      "<!-- solmet:catalog:end -->",
      `${"y".repeat(1600)}\n<!-- solmet:catalog:end -->`
    ),
    "utf8"
  );

  const doctor = json(run(cwd, ["doctor", "--json"]));
  assert.ok(doctor.rows.some((row) => row.level === "WARN" && /超过 4KB/.test(row.message)));
  assert.ok(doctor.rows.some((row) => row.level === "WARN" && /记忆目录 .* 超过 1536/.test(row.message)));
});

test("remember writes memory and journal, refreshes catalog and replaces the same section", () => {
  const cwd = setup();
  const first = json(run(cwd, [
    "remember", "--title", "缓存策略", "--summary", "列表缓存 30 秒；写操作后立即失效。",
    "--topic", "caching", "--json",
  ]));
  assert.equal(first.ok, true);
  assert.equal(first.memory, ".solmet/research/caching.md");
  const file = path.join(cwd, ".solmet", "research", "caching.md");
  assert.match(fs.readFileSync(file, "utf8"), /列表缓存 30 秒/);
  const journal = fs.readFileSync(path.join(cwd, first.journal), "utf8");
  assert.match(journal, /Memory: `\.solmet\/research\/caching\.md`/);
  assert.doesNotMatch(journal, /列表缓存 30 秒/);
  let agents = fs.readFileSync(path.join(cwd, "AGENTS.md"), "utf8");
  assert.match(agents, /缓存策略/);
  assert.equal((agents.match(/caching\.md/g) || []).length, 1);

  const second = json(run(cwd, [
    "remember", "--title", "缓存策略", "--summary", "列表缓存改为 60 秒；写操作后立即失效。",
    "--topic", "caching", "--json",
  ]));
  assert.equal(second.ok, true);
  const updated = fs.readFileSync(file, "utf8");
  assert.match(updated, /列表缓存改为 60 秒/);
  assert.doesNotMatch(updated, /列表缓存 30 秒/);
  assert.equal((updated.match(/缓存策略/g) || []).length, 1);
  agents = fs.readFileSync(path.join(cwd, "AGENTS.md"), "utf8");
  assert.equal((agents.match(/caching\.md/g) || []).length, 1);

  const tooLong = run(cwd, ["remember", "--title", "长摘要", "--summary", "x".repeat(601)]);
  assert.equal(tooLong.status, 1);
  assert.match(tooLong.stderr, /上限 600/);
  const both = run(cwd, ["remember", "--title", "双写", "--summary", "x", "--topic", "a", "--spec", "b"]);
  assert.equal(both.status, 1);
  assert.match(both.stderr, /一个位置/);
  const escaped = run(cwd, ["remember", "--title", "越界", "--summary", "x", "--topic", "../escape"]);
  assert.equal(escaped.status, 1);
  assert.match(escaped.stderr, /越界/);
});

test("archived alternatives are not surfaced by default recall", () => {
  const cwd = setup();
  startTask(cwd);
  const decisions = path.join(cwd, ".solmet", "research", "decisions");
  fs.mkdirSync(decisions, { recursive: true });
  fs.writeFileSync(path.join(decisions, "old-option.md"), "REJECTED_ONLY_CONTEXT 旧方案，已废弃。\n", "utf8");
  const brief = run(cwd, ["brief"]);
  assert.equal(brief.status, 0, brief.stderr);
  assert.doesNotMatch(brief.stdout, /REJECTED_ONLY_CONTEXT/);
});

test("skeleton updates only the generated section and preserves current facts", () => {
  const cwd = setup();
  fs.mkdirSync(path.join(cwd, "src", "features"), { recursive: true });
  fs.mkdirSync(path.join(cwd, "test"), { recursive: true });
  fs.writeFileSync(path.join(cwd, "src", "main.js"), "", "utf8");
  fs.writeFileSync(path.join(cwd, "test", "features.test.js"), "", "utf8");
  assert.equal(run(cwd, ["map", "--init"]).status, 0);
  const mapFile = path.join(cwd, ".solmet", "research", "project-context.md");
  const fact = "- 覆盖范围：src/features";
  fs.appendFileSync(mapFile, `${fact}\n`, "utf8");

  const generated = json(run(cwd, ["map", "--skeleton", "--json"]));
  assert.equal(generated.skeleton, true);
  assert.equal(generated.created, false);
  const text = fs.readFileSync(mapFile, "utf8");
  assert.match(text, /## 结构骨架/);
  assert.match(text, /src 子目录：`features\/`/);
  assert.match(text, /入口候选：`src\/main\.js`/);
  assert.match(text, /测试位置：`test\/`/);
  assert.match(text, /覆盖范围：src\/features/);
  assert.doesNotMatch(text, /尚未生成/);
});

test("help lists the commands", () => {
  const cwd = setup();
  const help = run(cwd, ["--help"]);
  assert.equal(help.status, 0);
  for (const name of ["init", "start", "status", "brief", "gate", "check", "recall", "remember", "archive", "map", "doctor", "skill"]) {
    assert.match(help.stdout, new RegExp(`solmet ${name}`));
  }
});

test("start, status and brief are usable without internal docs", () => {
  const cwd = setup();
  const request = "在数据列表中为每条记录增加“详情”入口，点击后从页面右侧打开抽屉，并在抽屉内完整呈现该记录的详情信息，参考其他界面的实现。调整数据列表的页面实现，按照新的交互要求重新组织相关字段的展示方式、顺序、格式；";
  const started = json(run(cwd, ["start", request, "--json"]));
  assert.equal(started.ok, true);
  assert.ok(started.meta.title.length <= 24, started.meta.title);
  assert.equal(started.meta.request, request);
  assert.ok(path.basename(started.task).length < 80, path.basename(started.task));
  const taskDir = activeTask(cwd);
  assert.ok(fs.existsSync(path.join(taskDir, "PRD.md")));
  assert.ok(fs.existsSync(path.join(taskDir, "TASK.md")));

  const status = json(run(cwd, ["status", "--json"]));
  assert.ok(status.title.length > 0 && status.title.length <= 24, status.title);
  assert.equal(status.status, "draft");
  assert.equal(status.gates.spec, "pending");
  assert.equal(status.gates.verified, "pending");

  const brief = run(cwd, ["brief"]);
  assert.equal(brief.status, 0, brief.stderr);
  assert.match(brief.stdout, /任务简报（brief）/);
  assert.match(brief.stdout, /下一步技能（Next skill）/);
  assert.ok(Buffer.byteLength(brief.stdout, "utf8") < 2048);
});

test("multiple active tasks require --task", () => {
  const cwd = setup();
  assert.equal(run(cwd, ["start", "记录列表增加关键词筛选"]).status, 0);
  assert.equal(run(cwd, ["start", "记录详情增加导出"]).status, 0);
  const status = run(cwd, ["status"]);
  assert.equal(status.status, 0);
  assert.match(status.stdout, /多个进行中的任务/);
  const list = fs.readdirSync(path.join(cwd, ".solmet", "tasks", "active"));
  const first = path.join(cwd, ".solmet", "tasks", "active", list[0]);
  const one = json(run(cwd, ["status", "--task", first, "--json"]));
  assert.equal(one.ok, true);
  assert.equal(one.task, first);
});

test("doctor works while multiple tasks are active and rejects the removed baseline flag", () => {
  const cwd = setup();
  assert.equal(run(cwd, ["start", "记录列表增加关键词筛选"]).status, 0);
  assert.equal(run(cwd, ["start", "记录详情增加导出"]).status, 0);
  const doctor = json(run(cwd, ["doctor", "--json"]));
  assert.equal(doctor.ok, true);
  assert.ok(!doctor.rows.some((row) => /进行中任务/.test(row.message)));
  const legacy = run(cwd, ["doctor", "--baseline"]);
  assert.equal(legacy.status, 1);
  assert.match(legacy.stderr, /doctor --baseline 已移除/);
});

test("spec gate rejects an incomplete PRD and accepts the manual acceptance list", () => {
  const cwd = setup();
  const taskDir = startTask(cwd);
  const draft = run(cwd, ["gate", "spec", "--approve", "--confirmation", "确认"]);
  assert.equal(draft.status, 1);
  assert.match(draft.stderr, /草稿|PRD/);

  fillPrd(taskDir, prdWithoutAcceptance());
  const missing = run(cwd, ["gate", "spec", "--approve", "--confirmation", "确认"]);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /人工验收/);

  fillPrd(taskDir);
  const approved = run(cwd, ["gate", "spec", "--approve", "--confirmation", "确认范围和验收清单"]);
  assert.equal(approved.status, 0, approved.stderr);
  const status = json(run(cwd, ["status", "--json"]));
  assert.equal(status.status, "spec-ready");
  assert.equal(status.gates.spec, "approved");
});

test("a short contract passes the spec gate without optional sections", () => {
  const cwd = setup();
  const taskDir = startTask(cwd);

  fillPrd(taskDir, SHORT_PRD.replace("1. 打开详情页，按钮显示“保存并关闭”。", "1. 待补充"));
  const placeholder = run(cwd, ["gate", "spec", "--approve", "--confirmation", "确认"]);
  assert.equal(placeholder.status, 1);
  assert.match(placeholder.stderr, /人工验收/);

  fillPrd(taskDir, SHORT_PRD.replace(/## 非目标[\s\S]*$/, ""));
  const noScope = run(cwd, ["gate", "spec", "--approve", "--confirmation", "确认"]);
  assert.equal(noScope.status, 1);
  assert.match(noScope.stderr, /非目标/);

  fillPrd(taskDir, SHORT_PRD);
  const approved = run(cwd, ["gate", "spec", "--approve", "--confirmation", "确认"]);
  assert.equal(approved.status, 0, approved.stderr);
});

test("spec gate accepts the target-behavior heading with numbered acceptance items", () => {
  const cwd = setup();
  const taskDir = startTask(cwd);
  fillPrd(
    taskDir,
    `# PRD · 列表关键词筛选

## 问题

使用者无法按编号或名称快速定位记录。

## 目标行为

筛选栏输入关键词后只显示匹配记录，清空后恢复全部；与状态筛选可组合。

## 人工验收

- A1. 入口：记录列表；操作：输入编号后查询；预期：只显示匹配记录。
- A2. 入口：记录列表；操作：清空关键词后查询；预期：恢复全部记录。

## 非目标

- 不做搜索联想。
`
  );
  const approved = run(cwd, ["gate", "spec", "--approve", "--confirmation", "确认"]);
  assert.equal(approved.status, 0, approved.stderr);
});

test("spec gate rejects an unfilled A1 placeholder", () => {
  const cwd = setup();
  const taskDir = startTask(cwd);
  fillPrd(
    taskDir,
    `# PRD · 修正按钮文案

## 问题

按钮文案与实际行为不一致。

## 目标行为

按钮显示“保存并关闭”。

## 人工验收

- A1. 待补充

## 非目标

- 不改保存逻辑。
`
  );
  const rejected = run(cwd, ["gate", "spec", "--approve", "--confirmation", "确认"]);
  assert.equal(rejected.status, 1);
  assert.match(rejected.stderr, /人工验收/);
});

test("spec gate adopts the PRD heading as the task title", () => {
  const cwd = setup();
  const taskDir = startTask(cwd);
  fillPrd(taskDir, SHORT_PRD);
  assert.equal(run(cwd, ["gate", "spec", "--approve", "--confirmation", "确认"]).status, 0);
  const status = json(run(cwd, ["status", "--json"]));
  assert.equal(status.title, "修正按钮文案");
});

test("start restores MSYS-mangled absolute paths in the request", () => {
  const cwd = setup();
  const taskDir = startTask(cwd, "C:/Program Files/Git/detect/tasks 的所有接口前需要增加 /api/v1");
  const text = fs.readFileSync(path.join(taskDir, "TASK.md"), "utf8");
  const meta = JSON.parse(text.match(/<!-- solmet\n([\s\S]*?)\n-->/)[1]);
  assert.equal(meta.request, "/detect/tasks 的所有接口前需要增加 /api/v1");
  assert.match(meta.id, /detect-tasks/);
});

test("gate approval requires the user's exact confirmation", () => {
  const cwd = setup();
  const taskDir = startTask(cwd);
  fillPrd(taskDir);
  const missing = run(cwd, ["gate", "spec", "--approve", "--by", "张三"]);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /--confirmation/);
  const approved = run(cwd, ["gate", "spec", "--approve", "--confirmation", "确认"]);
  assert.equal(approved.status, 0, approved.stderr);
  const taskText = fs.readFileSync(path.join(taskDir, "TASK.md"), "utf8");
  const meta = JSON.parse(taskText.match(/<!-- solmet\n([\s\S]*?)\n-->/)[1]);
  assert.equal(meta.gates.spec.confirmation, "确认");
  assert.ok(meta.gates.spec.by.length > 0);
});

test("changing the PRD after the spec gate makes the gate stale", () => {
  const cwd = setup();
  const taskDir = startTask(cwd);
  fillPrd(taskDir);
  assert.equal(run(cwd, ["gate", "spec", "--approve", "--confirmation", "确认"]).status, 0);
  fs.appendFileSync(path.join(taskDir, "PRD.md"), "\n新增范围。\n", "utf8");
  const status = json(run(cwd, ["status", "--json"]));
  assert.equal(status.status, "draft");
  assert.equal(status.gates.spec, "stale");
});

test("check requires the spec gate and records four checks with logs", () => {
  const cwd = setup();
  const taskDir = startTask(cwd);
  fillPrd(taskDir);
  const before = run(cwd, ["check"]);
  assert.equal(before.status, 1);
  assert.match(before.stderr, /spec/);

  assert.equal(run(cwd, ["gate", "spec", "--approve", "--confirmation", "确认"]).status, 0);
  const checked = run(cwd, ["check", "--json"]);
  assert.equal(checked.status, 0, checked.stderr);
  const payload = json(checked);
  assert.equal(payload.checks.length, 4);
  assert.deepEqual(payload.checks.map((item) => item.name), ["build", "typecheck", "lint", "test"]);
  assert.ok(payload.checks.every((item) => item.exit_code === 0));
  assert.ok(payload.checks.every((item) => fs.existsSync(item.log)));
  assert.ok(fs.existsSync(path.join(taskDir, "CHANGES.md")));
  const status = json(run(cwd, ["status", "--json"]));
  assert.equal(status.status, "verifying");
  assert.equal(status.checks, "4/4 passed");

  const changes = fs.readFileSync(path.join(taskDir, "CHANGES.md"), "utf8");
  assert.match(changes, /# 变更说明/);
  assert.match(changes, /## 修改说明/);
  assert.match(changes, /## 影响分析/);
  assert.match(changes, /## 检查结果/);
  assert.match(changes, /## 人工验收/);
  assert.match(changes, /构建（build）：通过（PASS）/);
});

test("introduced failures block the verified gate", () => {
  const cwd = setup();
  const taskDir = startTask(cwd);
  const pkgFile = path.join(cwd, "package.json");
  const pkg = JSON.parse(fs.readFileSync(pkgFile, "utf8"));
  pkg.scripts.build = 'node -e "console.error(\'ERROR: new build failure\'); process.exit(1)"';
  fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2), "utf8");
  fillPrd(taskDir);
  assert.equal(run(cwd, ["gate", "spec", "--approve", "--confirmation", "确认"]).status, 0);
  const checked = run(cwd, ["check"]);
  assert.equal(checked.status, 1);
  assert.match(checked.stdout, /本次引入（new）|待确认（unknown）/);
  assert.equal(json(run(cwd, ["status", "--json"])).status, "implementing");
  const blocked = run(cwd, ["gate", "verified", "--approve", "--confirmation", "验收通过"]);
  assert.equal(blocked.status, 1);
  assert.match(blocked.stderr, /blocking|本次引入/);
});

test("check records the baseline only on the first clean run", { skip: HAS_GIT ? false : "git 不可用" }, () => {
  const cwd = gitProject();
  assert.equal(run(cwd, ["init", "--agent", "qoder"]).status, 0);
  gitCommit(cwd, "init");
  const taskDir = startTask(cwd);
  fillPrd(taskDir);
  assert.equal(run(cwd, ["gate", "spec", "--approve", "--confirmation", "确认"]).status, 0);

  const baseline = json(run(cwd, ["check", "--json"]));
  assert.equal(baseline.ok, true);
  assert.equal(baseline.baseline_recorded, true);
  assert.equal(baseline.checks.length, 4);
  assert.ok(fs.existsSync(path.join(taskDir, "evidence", "baseline.json")));
  assert.equal(baseline.status, "spec-ready");

  fs.writeFileSync(path.join(cwd, "feature.txt"), "implemented\n", "utf8");
  const graded = json(run(cwd, ["check", "--json"]));
  assert.equal(graded.baseline_recorded, false);
  assert.equal(graded.ok, true);
  assert.equal(graded.status, "verifying");
});

test("check skips the baseline when the working tree already changed", { skip: HAS_GIT ? false : "git 不可用" }, () => {
  const cwd = gitProject();
  assert.equal(run(cwd, ["init", "--agent", "qoder"]).status, 0);
  gitCommit(cwd, "init");
  const taskDir = startTask(cwd);
  fillPrd(taskDir);
  assert.equal(run(cwd, ["gate", "spec", "--approve", "--confirmation", "确认"]).status, 0);
  fs.writeFileSync(path.join(cwd, "notes.txt"), "edited before the first check\n", "utf8");

  const graded = json(run(cwd, ["check", "--json"]));
  assert.equal(graded.baseline_recorded, false);
  assert.equal(fs.existsSync(path.join(taskDir, "evidence", "baseline.json")), false);
  assert.equal(graded.status, "verifying");
});

test("baseline classifies a pre-existing failure and verified gate needs an exception", { skip: HAS_GIT ? false : "git 不可用" }, () => {
  const cwd = gitProject();
  const pkgFile = path.join(cwd, "package.json");
  const pkg = JSON.parse(fs.readFileSync(pkgFile, "utf8"));
  pkg.scripts.build = 'node -e "console.error(\'ERROR: pre-existing build failure\'); process.exit(1)"';
  fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2), "utf8");
  assert.equal(run(cwd, ["init", "--agent", "qoder"]).status, 0);
  gitCommit(cwd, "init with a failing build");
  const taskDir = startTask(cwd);
  fillPrd(taskDir);
  assert.equal(run(cwd, ["gate", "spec", "--approve", "--confirmation", "确认"]).status, 0);

  const baseline = run(cwd, ["check"]);
  assert.equal(baseline.status, 0, baseline.stderr);
  assert.match(baseline.stdout, /基线（baseline）构建（build）：exit 1/);
  assert.match(baseline.stdout, /基线已记录/);
  assert.ok(fs.existsSync(path.join(taskDir, "evidence", "baseline.json")));

  fs.writeFileSync(path.join(cwd, "feature.txt"), "implemented\n", "utf8");
  const checked = run(cwd, ["check"]);
  assert.equal(checked.status, 0, checked.stderr);
  assert.match(checked.stdout, /既有失败（pre-existing）/);
  assert.match(checked.stdout, /--allow-pre-existing/);
  const blocked = run(cwd, ["gate", "verified", "--approve", "--confirmation", "验收通过"]);
  assert.equal(blocked.status, 1);
  assert.match(blocked.stderr, /--allow-pre-existing/);
  const verified = run(cwd, [
    "gate", "verified", "--approve", "--allow-pre-existing",
    "--confirmation", "确认既有失败为例外，验收通过",
  ]);
  assert.equal(verified.status, 0, verified.stderr);
  const changes = fs.readFileSync(path.join(taskDir, "CHANGES.md"), "utf8");
  assert.match(changes, /既有失败（pre-existing）/);
  assert.match(changes, /## 例外/);
  assert.equal(json(run(cwd, ["status", "--json"])).status, "verified");
});

test("verified gate records confirmation and optional app url", () => {
  const cwd = setup();
  const taskDir = startTask(cwd);
  fillPrd(taskDir);
  assert.equal(run(cwd, ["gate", "spec", "--approve", "--confirmation", "确认"]).status, 0);
  assert.equal(run(cwd, ["check"]).status, 0);
  const invalid = run(cwd, ["gate", "verified", "--approve", "--app-url", "http://user:pass@localhost/", "--confirmation", "验收"]);
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /--app-url/);
  const verified = run(cwd, [
    "gate", "verified", "--approve", "--app-url", "http://localhost:5173/",
    "--confirmation", "按清单验收通过",
  ]);
  assert.equal(verified.status, 0, verified.stderr);
  const taskText = fs.readFileSync(path.join(taskDir, "TASK.md"), "utf8");
  const meta = JSON.parse(taskText.match(/<!-- solmet\n([\s\S]*?)\n-->/)[1]);
  assert.equal(meta.status, "verified");
  assert.equal(meta.gates.verified.app_url, "http://localhost:5173/");
  assert.equal(meta.gates.verified.confirmation, "按清单验收通过");
  const changes = fs.readFileSync(path.join(taskDir, "CHANGES.md"), "utf8");
  assert.match(changes, /按清单验收通过/);
  assert.match(changes, /http:\/\/localhost:5173\//);
});

test("editing the change summary after verification makes the gate stale", () => {
  const cwd = setup();
  const taskDir = startTask(cwd);
  fillPrd(taskDir);
  assert.equal(run(cwd, ["gate", "spec", "--approve", "--confirmation", "确认"]).status, 0);
  assert.equal(run(cwd, ["check"]).status, 0);
  assert.equal(run(cwd, ["gate", "verified", "--approve", "--confirmation", "验收"]).status, 0);
  fs.appendFileSync(path.join(taskDir, "CHANGES.md"), "\n手改。\n", "utf8");
  const status = json(run(cwd, ["status", "--json"]));
  assert.equal(status.status, "verifying");
  assert.equal(status.gates.verified, "stale");
});

test("archive requires verified and writes the journal", () => {
  const cwd = setup();
  const taskDir = startTask(cwd);
  fillPrd(taskDir);
  assert.equal(run(cwd, ["gate", "spec", "--approve", "--confirmation", "确认"]).status, 0);
  const early = run(cwd, ["archive"]);
  assert.equal(early.status, 1);
  assert.match(early.stderr, /verified|已验收/);

  assert.equal(run(cwd, ["check"]).status, 0);
  assert.equal(run(cwd, ["gate", "verified", "--approve", "--confirmation", "验收"]).status, 0);
  const archived = run(cwd, ["archive", "--json"]);
  assert.equal(archived.status, 0, archived.stderr);
  const payload = json(archived);
  assert.ok(fs.existsSync(path.join(cwd, payload.task)));
  assert.ok(fs.existsSync(path.join(cwd, payload.journal)));
  const journal = fs.readFileSync(path.join(cwd, payload.journal), "utf8");
  assert.match(journal, /记录列表增加关键词筛选/);
  const index = fs.readFileSync(path.join(cwd, ".solmet", "tasks", "INDEX.md"), "utf8");
  assert.match(index, /记录列表增加关键词筛选/);
  assert.equal(fs.readdirSync(path.join(cwd, ".solmet", "tasks", "active")).length, 0);
});

test("doctor reports missing commands as a failure", () => {
  const cwd = emptyDir();
  fs.writeFileSync(path.join(cwd, "package.json"), JSON.stringify({ name: "bare", private: true }), "utf8");
  assert.equal(run(cwd, ["init", "--agent", "claude", "--json"]).status, 0);
  const doctor = json(run(cwd, ["doctor", "--json"]));
  assert.equal(doctor.ok, false);
  assert.ok(doctor.rows.some((row) => row.level === "FAIL" && /没有可执行的检查命令/.test(row.message)));
});
