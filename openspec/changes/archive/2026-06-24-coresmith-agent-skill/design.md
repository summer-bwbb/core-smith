## Context

Vue3 + TypeScript 基础版项目需要拆分为 Monorepo 核心包架构，支持多个定制化项目继承和同步。参考工具 api-doc-parser 已验证了三层架构模式（Plugin Manifest → Skill + Command Routing → Execution Layer）在 Agent Skill 中的可行性。CoreSmith 复用此架构，将重型文件操作交给 Node.js CLI 脚本，Agent 只负责意图识别和用户交互。

## Goals / Non-Goals

**Goals:**
- 一键将现有 Vue3 单体项目改造为 Monorepo（packages/core + apps/base-app）
- 一键创建定制化项目，自动链接核心包
- 核心包升级后定制版通过 `pnpm update` 自动同步
- 定制版可覆盖、扩展、追加基础版功能和样式
- 通过 NPM 公开分发，支持 9 个 AI 编码平台
- Agent 不读取业务源码，上下文安全

**Non-Goals:**
- 不重构业务代码的架构模式（如将路由改为工厂函数）
- 不处理 CI/CD 流水线或部署配置
- 不支持非 Vue3 技术栈（React、Angular 等）
- 不提供核心包的运行时覆写机制（override 由用户自行实现）

## Decisions

### D1: 三层架构复用 api-doc-parser 模式

采用与 api-doc-parser 完全一致的三层架构：

```
Layer 1: Plugin Manifest
  .claude-plugin/plugin.json  →  Claude Code
  gemini-extension.json       →  Gemini
  package.json                →  NPM 分发

Layer 2: Skill + Command Routing
  skills/<name>/SKILL.md      →  规范技能（唯一真实来源）
  .claude/skills/<name>/SKILL.md  →  平台指针（@../../skills/<name>/SKILL.md）
  .claude/commands/cs/*.md    →  斜杠命令路由

Layer 3: Execution Engine
  skills/scripts/cli.mjs      →  Node.js CLI（子命令模式）
```

**理由：** 已在 api-doc-parser 中验证过此模式的可行性和可维护性。

### D2: Node.js CLI 单一入口 + 子命令

```
node skills/scripts/cli.mjs analyze  --state <path>
node skills/scripts/cli.mjs extract  --state <path> --confirm
node skills/scripts/cli.mjs create   --state <path> --name <app-name>
```

**理由：** Vue3 项目必然有 Node.js 环境，无需额外依赖。单一入口文件减少维护成本，子命令模式与 api-doc-parser 的 Python 脚本模式一致。

### D3: State.json 跨阶段共享

```
/tmp/coresmith/state.json  (或 <project>/.coresmith/state.json)
```

存储内容：
- `projectRoot`: 项目根目录路径
- `detectedDirs`: 检测到的 src/ 子目录列表
- `uiFramework`: 检测到的 UI 框架名称和版本
- `aliasPattern`: 导入别名模式（@/ 或 ~/src）
- `routerType`: 路由类型（static / dynamic / mixed）
- `packageName`: 核心包名（用户确认后写入）
- `confirmedDirs`: 用户确认要提取的目录列表
- `customApps`: 已创建的定制版列表

**理由：** 与 api-doc-parser 的 state.json 模式一致，支持 pipeline 断点恢复。

### D4: 路由处理 — 提取为 baseRoutes 数组

cs-extract 在处理 router/ 目录时，执行以下调整：

```
原始 router/index.ts:
  const routes = [...]           →  export const baseRoutes = [...]
  const router = createRouter()  →  移到 apps/base-app/src/router/
```

**理由：** 导出为数组后，定制版可以 `.map()` 替换任意路由的组件，也可以 `.concat()` 追加新路由。这是定制能力（目标 3）的必要条件，且只是改变导出形式，不改变业务逻辑。

### D5: 路由类型检测 — 关键词扫描 + 用户确认

cs-scan 阶段通过 grep 检测 router/ 目录中的关键词（`addRoute`、`beforeEach`、`beforeResolve`），初判路由类型后交由用户确认。不读取源码文件内容。

**理由：** 平衡检测准确性与上下文安全原则。

### D6: 定制版模板 — 运行时动态生成

模板不使用静态文件，而由 Node.js 脚本根据 state.json 信息在运行时生成：

- `package.json`: UI 框架名 + 版本从 state 中读取
- `vite.config.ts`: alias 模式从 state 中读取
- `main.ts`: 是否包含 Pinia 从 state 中读取
- `router/index.ts`: 根据 routerType 生成（静态路由组装 or 动态路由适配）
- `App.vue`: 纯骨架，不包含任何核心包内部引用

**理由：** 确保定制版完全跟随基础版的技术栈，且不暴露核心包内部结构。

### D7: cs-confirm 为纯 SKILL.md 指令交互

确认阶段由 Agent 直接与用户交互（读取 state.json → 展示表格 → 等待输入 → 更新 state），不调用脚本。

**理由：** 确认阶段需要灵活的对话能力（追问 UI 框架、确认目录选择），脚本反而限制交互。

### D8: 上下文安全规则

```
① 禁止 Agent 读取业务源码
② cs-scan 仅执行 ls + grep，不读文件内容
③ cs-confirm 展示 <1KB 摘要表格
④ cs-extract/cs-create 全程由 Node.js 脚本完成，Agent 只读结果摘要
```

## Risks / Trade-offs

- **风险：** 路由 baseRoutes 导出调整可能与某些路由模式冲突（如使用了路由元信息的复杂嵌套路由）。**缓解：** cs-scan 检测路由复杂度，复杂情况提示用户手动调整。
- **风险：** 动态生成模板可能遗漏某些 UI 框架的特殊配置。**缓解：** 初始版本支持主流框架（Element Plus、Ant Design Vue、Naive UI），其他框架通过 state.json 中的 `uiFramework` 字段用户自行补充。
- **权衡：** 原 src/ 文件保留不删除 → 磁盘空间占用增加，但降低迁移风险。用户可手动清理。
- **权衡：** 不支持非 pnpm 包管理器的 workspace → 限制用户群体，但 pnpm 是 Vue3 生态事实标准。
