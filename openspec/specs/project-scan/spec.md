## Purpose

CoreSmith CLI 的 `analyze` 子命令，扫描目标 Vue3 项目的结构、依赖、路由模式等，输出分析结果到 state.json 供后续阶段使用。

## Requirements

### Requirement: Scan src/ subdirectories
CoreSmith CLI 的 `analyze` 子命令 SHALL 扫描目标项目 `src/` 目录下的一级子目录，识别可提取的模块目录（api、types、composables、hooks、utils、constants、interfaces、services、stores、store）和业务目录（views、components、router、layouts、assets、styles）。

#### Scenario: Standard Vue3 project structure
- **WHEN** 目标项目 src/ 下包含 api/、types/、composables/、views/、router/ 目录
- **THEN** 输出 detectedDirs: ["api", "types", "composables"]（可提取）和 allSrcDirs: 包含全部目录列表

#### Scenario: Non-standard directory names
- **WHEN** 目标项目 src/ 下包含 services/ 而非 api/，包含 hooks/ 而非 composables/
- **THEN** 仍然将 services/ 和 hooks/ 识别为可提取目录，写入 detectedDirs

### Requirement: Detect UI framework
CoreSmith CLI SHALL 从目标项目根目录的 package.json 中检测 UI 框架名称和版本，检查 dependencies 和 devDependencies 中的 element-plus、ant-design-vue、naive-ui、vant、arco-design 等。

#### Scenario: Element Plus detected
- **WHEN** package.json dependencies 中包含 "element-plus": "^2.7.0"
- **THEN** state.json 中写入 uiFramework: { name: "element-plus", version: "^2.7.0" }

#### Scenario: No UI framework found
- **WHEN** package.json 中未检测到任何已知 UI 框架
- **THEN** state.json 中写入 uiFramework: null，并在输出中提示用户手动指定

### Requirement: Detect import alias pattern
CoreSmith CLI SHALL 从目标项目的 tsconfig.json 或 vite.config.ts 中检测 import alias 配置，识别 @/ 或 ~/src 等路径别名模式。

#### Scenario: Standard @/ alias
- **WHEN** vite.config.ts 中配置了 resolve.alias: { '@': path.resolve(__dirname, 'src') }
- **THEN** state.json 中写入 aliasPattern: "@/"

#### Scenario: No alias configured
- **WHEN** 未检测到任何路径别名配置
- **THEN** state.json 中写入 aliasPattern: "@/"（使用默认值），并在输出中提示

### Requirement: Detect router type
CoreSmith CLI SHALL 通过 grep 关键词检测 router/ 目录中的路由模式：检查是否存在 addRoute、beforeEach、beforeResolve 等关键词来判断是静态路由、动态路由还是混合路由。不读取源码文件内容。

#### Scenario: Static router detected
- **WHEN** router/ 目录下未检测到 addRoute 或 beforeEach 关键词
- **THEN** state.json 中写入 routerType: "static"

#### Scenario: Dynamic router detected
- **WHEN** router/ 目录下检测到 addRoute 和 beforeEach 关键词
- **THEN** state.json 中写入 routerType: "dynamic"，在输出中标注此信息供用户确认

### Requirement: Detect package manager and dependencies
CoreSmith CLI SHALL 检测目标项目的包管理器（pnpm/npm/yarn）和核心依赖版本（vue、vue-router、pinia 等），写入 state.json。

#### Scenario: pnpm workspace detected
- **WHEN** 项目根目录存在 pnpm-lock.yaml
- **THEN** state.json 中写入 packageManager: "pnpm"

### Requirement: Write state.json
CoreSmith CLI 的 `analyze` 子命令 SHALL 将所有分析结果写入 state.json 文件，位于 /tmp/coresmith/state.json 或项目根目录下的 .coresmith/state.json（回退路径）。

#### Scenario: State file written successfully
- **WHEN** 分析完成
- **THEN** state.json 包含 projectRoot、detectedDirs、allSrcDirs、uiFramework、aliasPattern、routerType、packageManager、dependencies 字段

### Requirement: Output analysis summary
CoreSmith CLI SHALL 输出人类可读的分析摘要，包括检测到的目录列表、UI 框架、路由类型等，供 Agent 展示给用户。

#### Scenario: Analysis complete
- **WHEN** analyze 子命令执行完成
- **THEN** stdout 输出结构化的摘要文本（包含 SCAN_COMPLETE 标记），Agent 可直接展示
