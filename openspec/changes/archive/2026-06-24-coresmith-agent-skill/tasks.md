## 1. 项目脚手架

- [x] 1.1 创建项目根目录结构：package.json、SKILL.md、AGENTS.md、GEMINI.md、metadata.json、LICENSE、README.md
- [x] 1.2 创建 .claude-plugin/plugin.json 插件 manifest
- [x] 1.3 创建 gemini-extension.json 扩展 manifest

## 2. Node.js CLI 执行引擎

- [x] 2.1 创建 skills/scripts/cli.mjs 统一入口，实现子命令路由（analyze / extract / create）
- [x] 2.2 创建 skills/scripts/lib/state.mjs，实现 state.json 读写和路径解析（/tmp/coresmith/ 回退到 .coresmith/）
- [x] 2.3 创建 skills/scripts/lib/analyzer.mjs，实现项目分析：扫描 src/ 子目录、检测 UI 框架、检测 alias 模式、检测路由类型（关键词 grep）、检测包管理器和依赖
- [x] 2.4 创建 skills/scripts/lib/extractor.mjs，实现核心包抽取：拷贝目录、改写 import 路径（@/ → 包名）、调整 router 为 baseRoutes 导出、生成 package.json（peerDependencies）、生成 vite.config.ts（库模式）、生成 index.ts（聚合导出）、生成 pnpm-workspace.yaml
  - [x] 2.4.1 拷贝 confirmedDirs 中的 src/ 子目录到 packages/core/src/
  - [x] 2.4.2 改写 .ts/.js/.vue 文件中的别名导入路径为包名路径
  - [x] 2.4.3 调整 router/index.ts 为 baseRoutes 导出，生成 apps/base-app/src/router/ 中的 createRouter 实例化
  - [x] 2.4.4 生成 packages/core/package.json（name、peerDependencies、version）
  - [x] 2.4.5 生成 packages/core/vite.config.ts（库模式、ESM+CJS、peerDependencies external）
  - [x] 2.4.6 生成 packages/core/src/index.ts（聚合导出所有已提取目录）
  - [x] 2.4.7 生成或更新根目录 pnpm-workspace.yaml（packages/\* + apps/\*）
  - [x] 2.4.8 生成 apps/base-app/ 基础目录结构（package.json、vite.config.ts、main.ts、App.vue），UI 框架和 alias 配置跟随 state.json，使基础版在 monorepo 结构下可正常运行
- [x] 2.5 创建 skills/scripts/lib/creator.mjs，实现定制版创建：动态生成 package.json（UI 框架跟随）、动态生成 vite.config.ts（alias 跟随）、生成 router/index.ts（组装 baseRoutes）、生成 main.ts（按需包含 Pinia）、生成 App.vue（纯骨架）、创建空 views/ 目录、执行 pnpm install

## 3. 规范技能（Canonical Skills）

- [x] 3.1 创建 skills/using-coresmith/SKILL.md 元技能，定义 sub-skill 架构、pipeline 流程、调用策略、上下文安全规则
- [x] 3.2 创建 skills/cs-scan/SKILL.md，定义 Phase 1：调用 cli.mjs analyze、展示分析摘要、提示下一步
- [x] 3.3 创建 skills/cs-confirm/SKILL.md，定义 Phase 2：读取 state.json、展示确认表格、收集用户输入（包名、目录、路由类型）、更新 state.json
- [x] 3.4 创建 skills/cs-extract/SKILL.md，定义 Phase 3：调用 cli.mjs extract、展示提取结果摘要
- [x] 3.5 创建 skills/cs-create/SKILL.md，定义 Phase 4：询问项目名称、调用 cli.mjs create、展示启动命令
- [x] 3.6 创建 skills/cs-help/SKILL.md，定义帮助文档：命令列表、使用示例、FAQ

## 4. 多平台路由层（9 个平台）

- [x] 4.1 创建 .claude/skills/ 下 6 个指针文件（using-coresmith、cs-scan、cs-confirm、cs-extract、cs-create、cs-help），每个包含 @include 指向 canonical skills/
- [x] 4.2 创建 .claude/commands/cs/ 下 4 个命令路由文件（scan.md、extract.md、create.md、help.md），映射斜杠命令到 Skill 调用
- [x] 4.3 创建 .cursor/ 平台的 skills 指针 + commands 路由（同 .claude 结构）
- [x] 4.4 创建 .codex/ 平台的 skills 指针 + commands 路由
- [x] 4.5 创建 .gemini/ 平台的 skills 指针
- [x] 4.6 创建 .kimi/、.qoder/、.trae/、.opencode/ 平台的 skills 指针
- [x] 4.7 创建 .github/prompts/ 下的 GitHub Copilot prompt 文件

## 5. NPM 分发与文档

- [x] 5.1 完善 package.json：添加 files 字段、keywords、bin（如果需要）、postinstall/preuninstall 脚本
- [x] 5.2 创建 README.md：项目介绍、安装方式（npx agent-skill add）、使用示例、架构说明
- [x] 5.3 创建 docs/USAGE.md 详细使用指南
