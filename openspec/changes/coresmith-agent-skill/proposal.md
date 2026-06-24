## Why

现有 Vue3 + TypeScript 基础版项目需要同时支撑多个定制化客户版本。当前的痛点：Bug 修复需在基础版和所有定制版中重复修改，合并冲突频繁；基础版新增功能后定制版难以同步，只能手动迁移代码；UI 和路由难以复用，定制需求与基础版耦合严重。需要一个 Agent Skill 工具，像 api-doc-parser 一样可通过命令触发，自动将单体项目改造为 Monorepo 核心包架构，并支持一键创建定制化项目。

## What Changes

- 新增 `core-smith` Agent Skill 项目，遵循 api-doc-parser 的三层架构模式（Plugin Manifest → Skill + Command Routing → Execution Layer）
- 提供 4 个 sub-skill pipeline：`cs-scan`（项目分析）→ `cs-confirm`（配置确认）→ `cs-extract`（核心包抽取）→ `cs-create`（创建定制版）
- Node.js CLI 执行引擎（`coresmith analyze` / `extract` / `create` 子命令）
- 支持 9 个 AI 编码平台（Claude Code、Cursor、Codex、Gemini、Kimi、Qoder、Trae、OpenCode、GitHub Copilot）
- 通过 NPM 分发，支持 `npx agent-skill add` 安装
- 核心包路由导出为 `baseRoutes` 数组（非 router 实例），使定制版可选择性覆盖、扩展或追加路由
- 定制版脚手架的 UI 框架和样式完全跟随基础版，模板不暴露核心包内部实现
- 路由类型检测（静态/动态/混合），通过关键词扫描 + 用户确认方式，不读业务源码

## Capabilities

### New Capabilities
- `project-scan`: 扫描现有 Vue3 项目结构，检测可提取目录、UI 框架、路由类型、依赖等，输出分析结果到 state.json
- `config-confirm`: 将扫描结果展示给用户，支持交互式确认和修改包名、提取目录、路由模式等配置
- `core-extract`: 将基础版 src/ 中的指定目录提取到 packages/core/，改写 import 路径，生成核心包配置（package.json、vite.config.ts、index.ts），路由调整为导出 baseRoutes 数组
- `custom-create`: 基于核心包创建定制化项目脚手架，动态生成配置文件（UI 框架跟随基础版），生成路由组装代码和空的定制目录

### Modified Capabilities

（无现有能力需要修改）

## Impact

- **新增项目**：core-smith 为独立 NPM 包，不影响现有项目
- **目标项目**：执行 cs-extract 后，目标项目目录结构从单体变为 Monorepo（pnpm workspace），原 src/ 文件保留不删除
- **依赖**：需要 Node.js >= 18（Vue3 项目标配），pnpm workspace 支持
- **API**：无外部 API 依赖，纯本地文件操作
- **参考架构**：完全复用 api-doc-parser 的三层架构模式，包括 plugin manifest、canonical skills + platform pointers、state.json 跨阶段共享
