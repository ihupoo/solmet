# solmet

[English](README.md) | **简体中文**

轻量的任务工作流 + 项目记忆层，供 AI coding agent 在本地项目中按阶段执行任务。单流程、零运行时依赖、所有状态保存在项目内。

## 安装

```bash
npm i -g @ihupoo/solmet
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
AGENTS.md              # 托管块：下一步指针、检查命令与记忆目录
.qoder/skills/solmet/SKILL.md   # Qoder 路由技能（生成物）
```

Qoder 项目在 `init` 时生成路由技能：只负责运行 `solmet brief` 并按 `Next skill` 继续。其他 agent 使用 `AGENTS.md` 托管块。

纯咨询、解释代码、只读排查不建任务；≤2 个文件、≤30 行的前端界面/文案小改动（可逆、不动接口/数据/权限/依赖）会先提议直接改、经你同意后跳过任务（改变行为或决定时用 `solmet remember` 留痕）；其余改动才 `solmet start`。任务按交付划分而不是按消息划分：延续当前目标、无新验收标准的修正/返工/验证并入现有任务，出现新验收目标才新建。你明确授权直做（如“本会话直接做、不用逐条确认”）时，任务和 PRD 照建，但只播报不阻塞；接口/数据/权限/依赖或不可逆改动停一次确认；收尾验收仍需你确认；AI 不得自行进入。你确认人工验收清单后，同一轮记录验收门禁并归档。把 `.solmet/`、`AGENTS.md` 和生成的路由技能提交到仓库，中断恢复与交接都依赖这份状态；`tasks/INDEX.md` 是生成视图，不要手改。

## 工作流

只有一条流程：

```text
start
  → grill（按设计树分批追问）
  → spec（薄合同：问题/目标行为/人工验收/非目标，深度随改动）
  → gate spec（人工确认）
  → implement（先跑基线；在 seam 上 TDD）
  → check（build/typecheck/lint/test + 失败分类 + 证据）
  → 人工验收（按 PRD 清单）
  → gate verified（人工确认）
  → archive（移动任务 + 写 journal）
```

- 建任务不等于开始实现：规格和人工确认之后才写代码。
- 任务按交付划分：延续当前目标的修正、返工、验证并入现有任务，不另开新任务。
- 你确认人工验收后，同一轮完成 verified 门禁与 `archive`，不留下待验收任务堆积。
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
solmet recall "<查询>" [--source memory|archive|all] [--limit N] [--max-chars N] [--json]
solmet remember --title "<主题>" --summary "<结论与依据>" [--topic <research文件>] [--spec <spec文件>] [--json]
solmet archive [--task <path>] [--force] [--json]
solmet map [--init|--skeleton] [--json]
solmet doctor [--root <path>] [--deep] [--json]
solmet skill <name>
```

## 检查与基线

实现前先运行一次 `solmet check`：任务首次检查、配置了 git/svn 且工作区没有改动（`.solmet/` 自身状态除外）时，这次运行自动存档为基线（`evidence/baseline.json` 与 TASK.md 的 `baseline` 字段），不评分、不改任务状态；实现改动后再运行 `solmet check` 评分。基线记录命令、退出码、错误摘要、Node/OS、VCS revision、配置哈希和工作区状态。

`solmet check` 会把失败分类为本次引入（new）、既有（pre-existing）、无关（unrelated）或待确认（unknown）；只有 new 阻塞验收。既有/无关失败需要 `solmet gate verified --allow-pre-existing`，并在 `CHANGES.md` 的“例外”记录签名和原因。没有基线（无 VCS、工作区已有改动或并非首次检查）时，失败只能按改动文件启发式分类。

检查日志与基线放在任务目录的 `evidence/`。

## 记忆

- `.solmet/spec/`：长期契约与约定；
- `.solmet/research/project-context.md`：惰性项目地图，派生缓存，不是事实源；
- `.solmet/research/`：当前调查与权衡；
- `.solmet/research/decisions/`：被否/历史方案，默认不召回；
- `.solmet/journal/`：会话日志，只链接 topic，不复制正文；
- `AGENTS.md` 的“记忆目录”：最近 10 个 spec/research 主题的标题、一句话和路径。它是生成视图，上限 1.5KB，正文以文件为准；`init`、`remember`、`archive` 后自动刷新。

`solmet recall` 按关键词、中文二元组和引号短语在本地检索：默认搜 `spec/research`（排除 `decisions/`），`--source archive` 搜归档任务的 TASK/PRD/CHANGES，`--source all` 再带上 journal。结果标注 `updated_at`、来源；命中归档任务时附带状态、门禁和检查摘要。结果是历史记录，需核对代码。

`solmet remember` 记录没有任务的讨论、调试结论或架构决定：写一条 journal，可选把摘要写入/创建 `--topic`（research）或 `--spec`（spec）主题；`--summary` 上限 600 字符，超限直接报错，不自动截断。任务内知识仍由 `archive + memory-recording` 负责。

记忆卫生：同一事实变了就替换旧值，不追加、不建 `xxx-v2.md`；主机、ID、日期、命令和错误原文原样保留；计数从 TASK 的结构化 `checks` / `gates` 读取；一个事实一个家。详见 `solmet skill memory-recording`。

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

## 其他 Agent

`AGENTS.md` 是唯一通用契约；Qoder 由 `init` 生成路由技能。其他 Agent 按需在自身入口文件加一行指针，例如在 `CLAUDE.md` 写“先读 AGENTS.md，按 `solmet brief` 继续”。solmet 不预建平台矩阵、hooks、升级或迁移命令；没有实际使用场景就不生成任何适配文件。

## 边界

- 不自动提交、不推送、不创建 PR；
- 不包含测试用例管理、截图证据或远程验收页面；
- 不包含自动更新、后台服务或多任务队列；
- `recall` 只做本地词项、中文二元组和引号短语匹配，不调用 embedding、网络或外部数据库；
- 所有状态保存在项目内，不使用外部数据库。

## 测试

```bash
npm test
```

测试从 CLI 入口进入，在临时项目中断言任务状态、门禁、检查证据与自动基线、记忆目录、recall/remember、惰性地图、归档和 doctor 护栏。

## 参考项目

- [mini-trellis](https://github.com/Tiger-zzZ/mini-trellis)：记忆层语义参考（spec / research / journal 分离，开始时 recall、结束时 remember）。
- [grill-me](https://github.com/mattpocock/skills/tree/main/skills/productivity/grill-me)：设计树追问方式参考（与同仓库的 `grilling` 配合使用）。

本项目为原创实现，仅在流程组织与记忆语义上参考上述项目，未复用其代码。
