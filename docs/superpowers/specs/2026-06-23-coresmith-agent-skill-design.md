# CoreSmith Agent Skill - Technical Design Spec

> Date: 2026-06-23
> Status: Ready for implementation

## Overview

CoreSmith is an Agent Skill tool that transforms a Vue3 + TypeScript monolithic project into a Monorepo core-package architecture (pnpm workspace), and scaffolds custom app projects that inherit from the core package. It follows the proven three-layer architecture from api-doc-parser (Plugin Manifest → Skill + Command Routing → Execution Layer).

## Problem

Multiple customer-specific versions of a Vue3 base project share 80%+ of code but are maintained as separate forks. Bug fixes must be duplicated; new features require manual migration; UI and routing are tightly coupled. This tool automates the extraction and synchronization.

## Architecture

```
Layer 1: Plugin Manifest
  .claude-plugin/plugin.json  →  Claude Code
  gemini-extension.json       →  Gemini
  package.json                →  NPM distribution

Layer 2: Skill + Command Routing
  skills/<name>/SKILL.md      →  Canonical skills (source of truth)
  .claude/skills/<name>/SKILL.md  →  Platform pointers (@../../skills/<name>/SKILL.md)
  .claude/commands/cs/*.md    →  Slash command routing

Layer 3: Execution Engine
  skills/scripts/cli.mjs      →  Node.js CLI (subcommand mode)
```

### Pipeline Flow

```
cs-scan → cs-confirm → cs-extract → cs-create
  analyze     config      extract     scaffold
```

State is shared across all stages via `state.json` (at `/tmp/coresmith/state.json` or `<project>/.coresmith/state.json`).

## Goals

- One-click transform existing Vue3 monolith into Monorepo (`packages/core` + `apps/base-app`)
- One-click scaffold custom app that links to core package
- After core upgrade, custom apps sync via `pnpm update`
- Custom apps can override, extend, and append base features and styles
- Distribute via NPM, support 9 AI coding platforms
- Agent never reads business source code (context safety)

## Non-Goals

- Refactoring business code architecture patterns
- CI/CD pipeline or deployment configuration
- Non-Vue3 tech stacks (React, Angular, etc.)
- Runtime override mechanism (user implements themselves)

---

## Capability 1: project-scan (cs-scan)

Node.js CLI `analyze` subcommand. Scans the target project and writes results to `state.json`.

### Requirements

**R1: Scan src/ subdirectories**
Scan `src/` first-level subdirectories. Identify extractable modules (`api`, `types`, `composables`, `hooks`, `utils`, `constants`, `interfaces`, `services`, `stores`, `store`) and business directories (`views`, `components`, `router`, `layouts`, `assets`, `styles`).

- Standard Vue3 structure with `api/`, `types/`, `composables/`, `views/`, `router/` → detectedDirs: ["api", "types", "composables"]
- Non-standard names like `services/` or `hooks/` → still identified as extractable

**R2: Detect UI framework**
Read `package.json` dependencies/devDependencies for `element-plus`, `ant-design-vue`, `naive-ui`, `vant`, `arco-design`.

- Found: `uiFramework: { name: "element-plus", version: "^2.7.0" }`
- Not found: `uiFramework: null` + prompt user to specify manually

**R3: Detect import alias pattern**
Read `tsconfig.json` or `vite.config.ts` for path alias configuration.

- Standard `@` config: `aliasPattern: "@/"`
- Not found: default to `@/` with a warning

**R4: Detect router type**
Grep `router/` directory for `addRoute`, `beforeEach`, `beforeResolve` keywords. Classify as `static`, `dynamic`, or `mixed`.

- No keywords found: `routerType: "static"`
- Keywords found: `routerType: "dynamic"`, flag for user confirmation

**R5: Detect package manager and dependencies**
Check for `pnpm-lock.yaml` / `package-lock.json` / `yarn.lock`. Read core dependency versions (`vue`, `vue-router`, `pinia`).

**R6: Write state.json and output summary**
All results written to state.json. Stdout outputs human-readable summary with `SCAN_COMPLETE` marker for Agent display.

### state.json Fields

```json
{
  "projectRoot": "/path/to/project",
  "detectedDirs": ["api", "types", "composables"],
  "allSrcDirs": ["api", "types", "composables", "views", "components", "router", "layouts"],
  "uiFramework": { "name": "element-plus", "version": "^2.7.0" },
  "aliasPattern": "@/",
  "routerType": "static",
  "packageManager": "pnpm",
  "dependencies": { "vue": "^3.4.0", "vue-router": "^4.3.0", "pinia": "^2.1.0" }
}
```

---

## Capability 2: config-confirm (cs-confirm)

Pure SKILL.md instruction — Agent interacts with user directly (no script). Reads state.json, presents table, collects decisions, updates state.json.

### Requirements

**R1: Display analysis results as table**
Show detected extractable directories (marked), UI framework, router type, package manager.

**R2: Confirm package name**
Ask for core package NPM name. Default: `@company/core`. Write to `state.packageName`.

**R3: Confirm extraction directories**
Default: all `detectedDirs`. User can add or remove. Write to `state.confirmedDirs`.

**R4: Confirm router type**
Show detected type. If uncertain, present three options: A) Pure static B) Dynamic permission routing C) Static + dynamic hybrid.

**R5: Update state.json**
Write `packageName`, `confirmedDirs`, `routerType`, `confirmedAt` timestamp. Output confirmation summary and prompt to run cs-extract.

---

## Capability 3: core-extract (cs-extract)

Node.js CLI `extract` subcommand. The heavy-lifting stage — copies, transforms, generates.

### Requirements

**R1: Copy confirmed directories to packages/core**
Copy each dir in `confirmedDirs` from `src/` to `packages/core/src/`. Recursive copy preserving nested structure. **Original src/ files are NOT deleted or modified.**

**R2: Rewrite import paths**
In all `.ts/.js/.vue` files within the copied tree, replace alias imports:
- `import { x } from '@/composables/useUser'` → `import { x } from '@company/core/composables/useUser'`
- `import { x } from '~/src/api/request'` → `import { x } from '@company/core/api/request'`

**R3: Adjust router to baseRoutes export**
Transform `router/index.ts`:
- `const routes = [...]` → `export const baseRoutes = [...]`
- Move `createRouter()` instantiation to `apps/base-app/src/router/`
- Generate `apps/base-app/` base directory structure (package.json, vite.config.ts, main.ts, App.vue) with UI framework and alias config following state.json

**R4: Generate core package.json**
Fields: `name` (from state.packageName), `version`, `peerDependencies` (vue, vue-router, pinia, UI framework — versions from target project's package.json).

**R5: Generate core vite.config.ts**
Library mode build: ESM + CJS, entry `src/index.ts`, external all peerDependencies, vite-plugin-dts for type declarations.

**R6: Generate core index.ts**
Aggregate re-export of all extracted directories: `export * from './api'`, `export * from './types'`, etc.

**R7: Generate pnpm-workspace.yaml**
Create or update root `pnpm-workspace.yaml` with `packages: ["packages/*", "apps/*"]`.

**R8: Output extraction summary**
Stdout with `EXTRACT_COMPLETE` marker. Lists processed directories, generated files, errors/warnings.

---

## Capability 4: custom-create (cs-create)

Node.js CLI `create` subcommand. Scaffolds a new custom app under `apps/<name>/`.

### Requirements

**R1: Create directory structure**
`apps/<name>/src/`, `src/views/`, `src/router/`, `src/styles/`, plus root `package.json`, `vite.config.ts`, `index.html`.

**R2: Generate package.json following base UI framework**
Dynamically generated (not template file). Dependencies include base UI framework from state.json + `@company/core: "workspace:*"`. If no UI framework, only vue + vue-router + core.

**R3: Generate vite.config.ts following base alias pattern**
Alias config from `state.aliasPattern`.

**R4: Generate router assembling baseRoutes**
- Static type: import `baseRoutes` from core, create router with them, include empty `extraRoutes` placeholder
- Dynamic/mixed type: import `baseRoutes`, add dynamic routing guidance comments

**R5: Generate main.ts**
Include Pinia if `state.dependencies` contains it. Standard Vue app bootstrap.

**R6: Generate App.vue**
Pure skeleton — `<router-view>` with basic styles. No core package internal references.

**R7: Create empty views directory**
`src/views/.gitkeep` as customization entry point.

**R8: Run pnpm install**
Execute in app directory. Output success message or warning if fails (prompt manual install).

**R9: Update state.json**
Append app name to `state.customApps` array.

---

## Context Safety Rules

1. Agent MUST NOT read business source code
2. cs-scan only runs `ls` + `grep` keywords, never reads file content
3. cs-confirm displays < 1KB summary tables only
4. cs-extract / cs-create run entirely through Node.js scripts; Agent only reads output summaries

## Key Decisions Summary

| Decision | Choice | Rationale |
|----------|--------|-----------|
| D1: Three-layer architecture | Reuse api-doc-parser pattern | Proven in production |
| D2: Single CLI entry + subcommands | `cli.mjs analyze/extract/create` | Vue3 projects always have Node.js |
| D3: state.json cross-stage | `/tmp/coresmith/` or `.coresmith/` | Pipeline breakpoint recovery |
| D4: Router → baseRoutes array export | `export const baseRoutes = [...]` | Enables custom app override/extend |
| D5: Router type detection | keyword grep + user confirm | Balance accuracy vs context safety |
| D6: Custom app templates | Runtime dynamic generation (not static files) | Follows base tech stack exactly |
| D7: cs-confirm is pure Agent interaction | No script calls | Flexible conversation needed |
| D8: Context safety | Agent reads only summaries | Business code never in context |

## Risks

| Risk | Mitigation |
|------|-----------|
| baseRoutes export conflicts with complex nested routes | cs-scan detects complexity, prompts manual adjustment |
| Dynamic template misses some UI framework configs | Initial version supports Element Plus / Ant Design Vue / Naive UI only |
| Original src/ kept → disk usage doubles | Users can manually clean after verification |
| pnpm-only workspace | pnpm is the de facto Vue3 ecosystem standard |
