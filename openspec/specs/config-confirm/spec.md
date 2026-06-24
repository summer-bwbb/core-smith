## Purpose

cs-confirm 技能，将分析结果展示给用户，支持交互式确认和修改包名、提取目录、路由模式等配置，更新 state.json。

## Requirements

### Requirement: Display analysis results as table
cs-confirm 的 SKILL.md 指令 SHALL 读取 state.json，将分析结果以表格形式展示给用户，包含：检测到的可提取目录、UI 框架、路由类型、包管理器。

#### Scenario: Standard display
- **WHEN** state.json 中包含完整的分析结果
- **THEN** Agent 展示表格，包含目录列表（标记哪些将被提取）、UI 框架名称和版本、路由类型

### Requirement: Confirm package name
cs-confirm SHALL 向用户询问核心包的 NPM 包名，默认值为 @company/core。用户确认后写入 state.json 的 packageName 字段。

#### Scenario: User accepts default
- **WHEN** 用户未输入自定义包名，直接确认
- **THEN** state.json 中写入 packageName: "@company/core"

#### Scenario: User provides custom name
- **WHEN** 用户输入 "@acme/shared-core"
- **THEN** state.json 中写入 packageName: "@acme/shared-core"

### Requirement: Confirm extraction directories
cs-confirm SHALL 允许用户修改默认的提取目录列表。默认提取 state.json 中 detectedDirs 列出的所有目录，用户可增加或移除。

#### Scenario: User removes a directory
- **WHEN** 默认提取 ["api", "types", "composables", "hooks", "utils"]，用户移除 "hooks"
- **THEN** state.json 中写入 confirmedDirs: ["api", "types", "composables", "utils"]

#### Scenario: User adds a directory
- **WHEN** 用户要求额外提取 "stores" 目录
- **THEN** confirmedDirs 中包含 "stores"

### Requirement: Confirm router type
cs-confirm SHALL 展示检测到的路由类型（static / dynamic / mixed），并要求用户确认。如果检测结果不确定，主动询问用户。

#### Scenario: Detection matches user expectation
- **WHEN** 检测结果为 "static"，用户确认
- **THEN** state.json 中 routerType 保持 "static"

#### Scenario: Detection uncertain
- **WHEN** 检测到部分动态路由关键词但不确定
- **THEN** Agent 询问："检测到您的项目可能使用了动态路由，请确认路由类型：A) 纯静态路由 B) 动态权限路由 C) 静态+动态混合"

### Requirement: Update state.json after confirmation
cs-confirm SHALL 将用户确认的所有决策（packageName、confirmedDirs、routerType）更新到 state.json，并写入 confirmedAt 时间戳。

#### Scenario: Confirmation complete
- **WHEN** 用户确认了所有配置项
- **THEN** state.json 中新增 packageName、confirmedDirs、confirmedAt 字段，Agent 输出确认摘要并提示可执行 cs-extract
