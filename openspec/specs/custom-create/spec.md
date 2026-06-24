## Purpose

CoreSmith CLI 的 `create` 子命令，基于核心包创建定制化项目脚手架，动态生成配置文件（UI 框架跟随基础版），生成路由组装代码和空的定制目录。

## Requirements

### Requirement: Create custom app directory structure
CoreSmith CLI 的 `create` 子命令 SHALL 在 apps/<name>/ 下创建定制化项目的完整目录结构，包含 src/、src/views/、src/router/、src/styles/ 等子目录。

#### Scenario: Standard creation
- **WHEN** 执行 create --name vip-client
- **THEN** 创建 apps/vip-client/ 目录，包含 src/、src/views/、src/router/、src/styles/ 子目录和根目录的 package.json、vite.config.ts、index.html

### Requirement: Generate custom app package.json following base UI framework
CoreSmith CLI SHALL 动态生成定制版的 package.json，依赖项从 state.json 中读取基础版的 UI 框架名称和版本，自动添加 @company/core 为 workspace 依赖。不使用静态模板文件。

#### Scenario: Base uses Element Plus
- **WHEN** state.json 中 uiFramework 为 { name: "element-plus", version: "^2.7.0" }
- **THEN** 定制版 package.json 的 dependencies 包含 "element-plus": "^2.7.0" 和 "@company/core": "workspace:*"

#### Scenario: Base uses no UI framework
- **WHEN** state.json 中 uiFramework 为 null
- **THEN** 定制版 package.json 不包含 UI 框架依赖，仅包含 vue、vue-router 和 @company/core

### Requirement: Generate custom app vite.config.ts following base alias pattern
CoreSmith CLI SHALL 动态生成定制版的 vite.config.ts，alias 配置从 state.json 的 aliasPattern 读取。

#### Scenario: Base uses @/ alias
- **WHEN** state.json 中 aliasPattern 为 "@/"
- **THEN** 定制版 vite.config.ts 配置 resolve.alias: { '@': path.resolve(__dirname, 'src') }

### Requirement: Generate custom app router assembling baseRoutes
CoreSmith CLI SHALL 生成定制版的 src/router/index.ts，从核心包导入 baseRoutes 并组装为 router 实例，预留 extraRoutes 占位。

#### Scenario: Static router type
- **WHEN** state.json 中 routerType 为 "static"
- **THEN** 生成的 router/index.ts 包含 `import { baseRoutes } from '@company/core'`，创建 router 实例时使用 baseRoutes，并包含空的 extraRoutes 数组占位和注释示例

#### Scenario: Dynamic router type
- **WHEN** state.json 中 routerType 为 "dynamic" 或 "mixed"
- **THEN** 生成的 router/index.ts 包含从核心包导入 baseRoutes 的语句，以及动态路由相关的注释引导，提示用户如何接入自己的菜单 API

### Requirement: Generate custom app main.ts
CoreSmith CLI SHALL 生成定制版的 src/main.ts，根据 state.json 中的依赖信息决定是否引入 Pinia。

#### Scenario: Base project uses Pinia
- **WHEN** state.json dependencies 中包含 pinia
- **THEN** main.ts 中包含 `import { createPinia } from 'pinia'` 和 `app.use(createPinia())`

#### Scenario: Base project does not use Pinia
- **WHEN** state.json dependencies 中不包含 pinia
- **THEN** main.ts 中不包含 Pinia 相关代码

### Requirement: Generate custom App.vue as clean skeleton
CoreSmith CLI SHALL 生成定制版的 src/App.vue，内容为纯骨架组件，不包含任何核心包内部引用或业务逻辑。

#### Scenario: Clean skeleton generated
- **WHEN** 定制版创建完成
- **THEN** App.vue 仅包含基础的 template（router-view）和基本样式，不引用 @company/core 的任何内部模块

### Requirement: Create empty views directory for customization
CoreSmith CLI SHALL 在定制版中创建空的 src/views/ 目录（包含 .gitkeep），作为用户放置定制页面组件的位置。

#### Scenario: Views directory ready
- **WHEN** 定制版创建完成
- **THEN** apps/<name>/src/views/ 目录存在，包含 .gitkeep 文件

### Requirement: Run pnpm install after creation
CoreSmith CLI SHALL 在定制版目录中尝试执行 pnpm install。如果失败则输出警告信息，提示用户手动安装。

#### Scenario: Install succeeds
- **WHEN** pnpm install 执行成功
- **THEN** 输出 "依赖安装完成" 提示

#### Scenario: Install fails
- **WHEN** pnpm install 执行失败
- **THEN** 输出警告 "自动安装失败，请在 apps/<name>/ 目录下手动执行 pnpm install"

### Requirement: Update state.json with custom app info
CoreSmith CLI SHALL 在创建完成后，将新定制版名称追加到 state.json 的 customApps 数组中。

#### Scenario: First custom app
- **WHEN** 首次创建定制版 vip-client
- **THEN** state.json 中新增 customApps: ["vip-client"]

#### Scenario: Additional custom app
- **WHEN** 已有 customApps: ["vip-client"]，再创建 customer-a
- **THEN** state.json 中 customApps 更新为 ["vip-client", "customer-a"]
