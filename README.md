# solmet

轻量的任务工作流 + 项目记忆层，供 AI coding agent 在本地项目中按阶段执行任务。单流程、零运行时依赖、所有状态保存在项目内。

## 安装

```bash
npm i -g solmet
# 或本地安装
npm i -g .
# 开发时
npm link
```

需要 Node.js >= 18.17。

## 快速开始

```bash
cd your-project
solmet init
solmet start "列表页增加关键词筛选"
```

`init` 会识别包管理器、build/typecheck/lint/test 命令和 git/svn 工作副本（只读），并生成：

```text
.solmet/
  config.json
  spec/                # 长期规则，一个主题一个文件
  research/            # 当前调查与权衡；decisions/ 按需创建，默认不召回
  journal/             # 会话日志，按日期
  tasks/active/
  tasks/archive/
  tasks/INDEX.md       # CLI 生成的视图，不是事实源
AGENTS.md              # 托管块：下一步指针与检查命令
.qoder/skills/solmet/SKILL.md   # Qoder 路由技能（生成物）
```

Qoder 项目在 `init` 时生成路由技能：只负责运行 `solmet brief` 并按 `Next skill` 继续。其他 agent 使用 `AGENTS.md` 托管块。

纯咨询、解释代码、只读排查不建任务；只有要产生代码或文件变更时才 `solmet start`。把 `.solmet/`、`AGENTS.md` 和生成的路由技能提交到仓库，中断恢复与交接都依赖这份状态；`tasks/INDEX.md` 是生成视图，不要手改。

## 工作流

只有一条流程：

```text
start
  → grill（按设计树分批追问）
  → spec（薄 PRD + 测试 seam + 人工验收 3–5 条）
  → gate spec（人工确认）
  → implement（先跑基线；在 seam 上 TDD）
  → check（build/typecheck/lint/test + 失败分类 + 证据）
  → 人工验收（按 PRD 清单）
  → gate verified（人工确认）
  → archive（移动任务 + 写 journal）
```

- 建任务不等于开始实现：规格和人工确认之后才写代码。
- 人工门只记录用户明确确认；`--confirmation` 必填，`--by` 默认系统用户名。
- `check` 记录检查日志和失败分类：`new` 阻塞验收；`pre-existing` / `unrelated` 需要 `--allow-pre-existing` 记录例外。
- `check` 通过后生成 `CHANGES.md`，可直接用作 commit message 或 PR 描述草稿；solmet 不提交、不推送。
- PRD 改动会使 spec 门禁失效；PRD/CHANGES/checks 改动会使 verified 失效。

## 命令

```bash
solmet init [--agent qoder] [--vcs git|svn|none] [--force] [--json]
solmet start "<任务描述>" [--title ...] [--json]
solmet status [--task <path>] [--json]
solmet brief [--task <path>] [--json]
solmet gate spec --approve [--by <人>] --confirmation "<用户原话>"
solmet gate spec --reject [--by <人>] --reason "..."
solmet gate verified --approve [--app-url <URL>] [--by <人>] --confirmation "<用户原话>" [--allow-pre-existing]
solmet check [--task <path>] [--json]
solmet archive [--task <path>] [--force] [--json]
solmet map [--init|--skeleton] [--json]
solmet doctor [--root <path>] [--deep] [--baseline [--only <名称>|--all]] [--json]
solmet skill <name>
```

## 检查与基线

实现前运行 `solmet doctor --baseline`（默认只跑 build，`--only typecheck` 或 `--all` 可选）。它记录命令、退出码、错误摘要、Node/OS、VCS revision、配置哈希和工作区状态。

`solmet check` 会把失败分类为本次引入（new）、既有（pre-existing）、无关（unrelated）或待确认（unknown）；只有 new 阻塞验收。既有/无关失败需要 `solmet gate verified --allow-pre-existing`，并在 `CHANGES.md` 的“例外”记录签名和原因。

检查日志与基线放在任务目录的 `evidence/`。

## 记忆

- `.solmet/spec/`：长期契约与约定；
- `.solmet/research/project-context.md`：惰性项目地图，派生缓存，不是事实源；
- `.solmet/research/`：当前调查与权衡；
- `.solmet/research/decisions/`：被否/历史方案，默认不召回；
- `.solmet/journal/`：会话日志，只链接 topic，不复制正文。

任务状态只在任务目录的 `TASK.md`；不建全局 ledger，不建 daemon，不建第二套状态。

archive 时如果产生了可复用知识，先加载 `solmet skill memory-recording`，按它的两个测试决定是否写入 spec/research；不要复制 PRD 正文。

## 项目地图（惰性，可选）

默认不预生成全量项目地图。只有任务需要跨模块导航时，才按需建立：

```bash
solmet map            # 查看状态、依据 commit、覆盖范围
solmet map --init     # 只建模板，不扫描仓库
solmet map --skeleton # 可选：生成一屏静态结构骨架，保留当前事实
```

地图只写当前结构事实，不写返工历史、需求决策、验收证据或代码片段；与代码冲突时以代码为准；不参与门禁。

## VCS

solmet 只读识别 git/svn：工作副本根、revision、status、改动文件，用于基线溯源和项目地图。它不执行任何 `git` / `svn` 写操作。

## 边界

- 不自动提交、不推送、不创建 PR；
- 不包含测试用例管理、截图证据或远程验收页面；
- 不包含自动更新、后台服务或多任务队列；
- 所有状态保存在项目内，不使用外部数据库。

## 测试

```bash
npm test
```

测试从 CLI 入口进入，在临时项目中断言任务状态、门禁、检查证据、惰性地图、归档和 doctor 行为。

## 参考项目

- [mini-trellis](https://github.com/Tiger-zzZ/mini-trellis)：记忆层语义参考（spec / research / journal 分离，开始时 recall、结束时 remember）。
- [grill-me](https://github.com/mattpocock/skills/tree/main/skills/productivity/grill-me)：设计树追问方式参考（与同仓库的 `grilling` 配合使用）。

本项目为原创实现，仅在流程组织与记忆语义上参考上述项目，未复用其代码。
