## Purpose

CoreSmith CLI 的 `extract` 子命令，将基础版 src/ 中的指定目录提取到 packages/core/，改写 import 路径，生成核心包配置，路由调整为导出 baseRoutes 数组。

## Requirements

### Requirement: Copy confirmed directories to packages/core
CoreSmith CLI 的 `extract` 子命令 SHALL 将 state.json 中 confirmedDirs 列出的 src/ 子目录拷贝到 packages/core/src/ 目录下。原始 src/ 文件保留不删除。

#### Scenario: Standard extraction
- **WHEN** confirmedDirs 为 ["api", "types", "composables", "utils"]
- **THEN** 将 src/api/ → packages/core/src/api/，src/types/ → packages/core/src/types/，依此类推，原始文件完整保留

#### Scenario: Directory contains nested subdirectories
- **WHEN** src/api/ 下包含子目录 src/api/user/、src/api/order/
- **THEN** 递归拷贝整个目录树到 packages/core/src/api/

### Requirement: Rewrite import paths
CoreSmith CLI SHALL 在拷贝文件时，将所有 .ts/.js/.vue 文件中的原始别名导入路径替换为核心包包名路径。

#### Scenario: Replace @/ alias
- **WHEN** 文件中存在 `import { useUser } from '@/composables/useUser'`
- **THEN** 替换为 `import { useUser } from '@company/core/composables/useUser'`（包名从 state.json 的 packageName 读取）

#### Scenario: Replace ~/src alias
- **WHEN** 文件中存在 `import { api } from '~/src/api/request'`
- **THEN** 替换为 `import { api } from '@company/core/api/request'`

#### Scenario: No alias imports found
- **WHEN** 文件中不存在任何别名导入
- **THEN** 文件原样拷贝，不做任何修改

### Requirement: Adjust router export to baseRoutes array
CoreSmith CLI SHALL 在处理 router/ 目录时，将路由数组提取为 `export const baseRoutes = [...]` 导出形式，将 createRouter 实例化逻辑移到 apps/base-app/ 中。

#### Scenario: Static router with named routes array
- **WHEN** 原 router/index.ts 中存在 `const routes = [...]` 和 `const router = createRouter({ routes })`
- **THEN** packages/core/src/router/index.ts 中导出 `export const baseRoutes = [...]`，apps/base-app/src/router/ 中创建新的 createRouter 调用

#### Scenario: Router without named routes variable
- **WHEN** 原 router/index.ts 中路由直接内联在 createRouter 调用中
- **THEN** 提取路由数组为 `export const baseRoutes = [...]`，保持路由配置内容不变

### Requirement: Generate core package.json
CoreSmith CLI SHALL 生成 packages/core/package.json，包含从 state.json 读取的包名、版本号，从目标项目 package.json 提取的 peerDependencies（vue、vue-router、pinia、UI 框架等）。

#### Scenario: Standard generation
- **WHEN** state.json 中 packageName 为 "@company/core"，目标项目依赖 vue ^3.4.0 和 element-plus ^2.7.0
- **THEN** 生成 package.json 包含 name: "@company/core"、peerDependencies 中包含 vue 和 element-plus 及其版本

### Requirement: Generate core vite.config.ts
CoreSmith CLI SHALL 生成 packages/core/vite.config.ts，配置为库模式构建（ESM + CJS），包含 vite-plugin-dts 类型声明生成。

#### Scenario: Library mode config
- **WHEN** 核心包已生成
- **THEN** vite.config.ts 配置 build.lib 入口为 src/index.ts，formats 为 ['es', 'cjs']，external 包含 peerDependencies 中的所有包

### Requirement: Generate core index.ts
CoreSmith CLI SHALL 生成 packages/core/src/index.ts，聚合导出所有已提取的模块目录。

#### Scenario: Standard aggregation
- **WHEN** 已提取 api/、types/、composables/、utils/、router/
- **THEN** index.ts 中包含 `export * from './api'`、`export * from './types'` 等所有目录的 re-export

### Requirement: Generate pnpm-workspace.yaml
CoreSmith CLI SHALL 在项目根目录生成或更新 pnpm-workspace.yaml，包含 packages/* 和 apps/* 路径。

#### Scenario: File does not exist
- **WHEN** 项目根目录没有 pnpm-workspace.yaml
- **THEN** 创建包含 `packages: ["packages/*", "apps/*"]` 的 workspace 配置

#### Scenario: File exists but missing apps/*
- **WHEN** pnpm-workspace.yaml 已存在但只包含 packages/*
- **THEN** 更新文件，追加 apps/* 路径

### Requirement: Output extraction summary
CoreSmith CLI 的 `extract` 子命令 SHALL 输出提取结果摘要，包含已处理的目录数量、生成的文件列表、任何错误或警告。

#### Scenario: Extraction complete
- **WHEN** 提取成功完成
- **THEN** stdout 输出包含 EXTRACT_COMPLETE 标记的摘要，列出每个已处理目录和生成的配置文件

### Requirement: Preserve original src/ files
CoreSmith CLI 在执行提取时 SHALL NOT 删除或修改原始 src/ 目录中的任何文件。所有操作均为"拷贝 + 生成"，确保基础版在改造后仍可正常运行。

#### Scenario: Original files intact
- **WHEN** 提取完成后
- **THEN** 原始 src/api/、src/types/ 等目录的文件内容和结构与改造前完全一致
