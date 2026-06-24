# core-smith

[![Agent Skill](https://img.shields.io/badge/Agent-Skill-6366f1)](SKILL.md)
[![Vue3](https://img.shields.io/badge/Vue-3.x-42b883)](https://vuejs.org/)
[![Monorepo](https://img.shields.io/badge/Monorepo-pnpm-85ea2d)](https://pnpm.io/workspaces)
[![Version](https://img.shields.io/badge/version-0.0.1-blue)](metadata.json)
[![Platforms](https://img.shields.io/badge/platforms-9-8b5cf6)](docs/USAGE.md)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![GitHub](https://img.shields.io/badge/GitHub-summer--bwbb/core--smith-181717?logo=github)](https://github.com/summer-bwbb/core-smith)

---

**English** | [中文](README.zh.md)

---

## What is CoreSmith

**CoreSmith** is an **Agent Skill** that transforms Vue3 + TypeScript monolithic projects into a **monorepo core-package architecture**. It extracts shared modules into `packages/core`, scaffolds `apps/base-app` with full Vue3 setup, and supports creating custom app projects that import from the core package.

The skill runs a **4-phase pipeline** -- scan, confirm, extract, create -- each phase is a separate sub-skill with its own slash command, giving you fine-grained control over the transformation.

---

## Quick Start

### Step 1: Install

Choose one of three installation methods:

| Method | Command | Best For |
| --- | --- | --- |
| **Plugin** (Claude Code) | `npx agent-skill add core-smith` | Claude Code users |
| **NPM** | `npm install -g core-smith-skill` | Cross-platform, auto-updates |
| **Manual** | `git clone` + copy `skills/` to your assistant's config dir | Custom setups, offline |

### Step 2: Navigate to your Vue3 project

```shell
cd /path/to/your-vue3-project
```

### Step 3: Run the pipeline

```shell
/cs:scan             # Phase 1: Scan project structure and detect configuration
/cs:confirm          # Phase 2: Review scan results and configure extraction settings
/cs:extract          # Phase 3: Extract core package from the project
/cs:create my-app    # Phase 4: Scaffold a new custom app that imports from core
/cs:help             # Show detailed usage instructions
```

Or just say **"extract core package from my Vue3 project"** in natural language -- the agent will chain through all phases automatically.

---

## How It Works

CoreSmith runs a 4-phase pipeline to transform your Vue3 monolith:

```text
Phase 1: SCAN          Phase 2: CONFIRM         Phase 3: EXTRACT           Phase 4: CREATE
+----------------+    +------------------+    +--------------------+    +-------------------+
| Detect project | -> | Review detected  | -> | Copy confirmed     | -> | Scaffold custom   |
| structure,     |    | directories,     |    | directories into   |    | app with imports  |
| UI framework,  |    | select what to   |    | packages/core,     |    | from core package |
| router, aliases|    | extract to core  |    | rewrite imports    |    |                   |
+----------------+    +------------------+    +--------------------+    +-------------------+
```

### Phase 1: Scan (`/cs:scan`)

Analyzes your project and detects:

- **Source directories** -- `composables/`, `stores/`, `utils/`, `types/`, `api/`, etc.
- **UI framework** -- Element Plus, Ant Design Vue, Naive UI, Vant, Arco Design
- **Router type** -- static / dynamic / mixed (keyword-based detection)
- **Path aliases** -- `@/`, `~/src`, or custom patterns from tsconfig/vite.config
- **Package manager** -- pnpm, npm, or yarn

Output: `state.json` with all scan results.

### Phase 2: Confirm (`/cs:confirm`)

Purely conversational -- no files written. You review the scan results and decide:

- Which directories to include in the core package
- Core package name (default: `@<project>/core`)
- Confirm router type

### Phase 3: Extract (`/cs:extract`)

Creates `packages/core/` with:

- Confirmed source files copied from `src/` (original files preserved)
- Import paths rewritten (`@/composables/foo` → `@my-core/composables/foo`)
- Router adjusted to export `baseRoutes` array (not a router instance)
- `package.json` with peerDependencies, `vite.config.ts` in library mode (ESM+CJS)
- `apps/base-app/` with full Vue3 setup importing from core
- `pnpm-workspace.yaml` for monorepo

### Phase 4: Create (`/cs:create <name>`)

Scaffolds `apps/<name>/` with:

- Dynamic `package.json` -- UI framework and alias follow base project
- `router/index.ts` -- imports `baseRoutes` from core, with `extraRoutes` placeholder
- `main.ts` -- conditional Pinia setup
- `App.vue` -- clean skeleton with `<router-view />`
- Empty `views/` directory with `.gitkeep` for customization

---

## What Gets Generated

**Before (monolith):**

```text
my-vue-app/
├── src/
│   ├── api/               API modules
│   ├── composables/       Shared composables
│   ├── types/             TypeScript types
│   ├── utils/             Utility functions
│   ├── router/            Vue Router config
│   ├── views/             Page components
│   ├── components/        UI components
│   ├── App.vue
│   └── main.ts
├── vite.config.ts
└── package.json
```

**After (monorepo):**

```text
my-vue-app/
├── packages/
│   └── core/                    Extracted shared modules
│       ├── src/
│       │   ├── api/
│       │   ├── composables/
│       │   ├── types/
│       │   ├── utils/
│       │   ├── router/          Exports baseRoutes array
│       │   └── index.ts         Barrel export
│       ├── package.json         @my-vue-app/core
│       └── vite.config.ts       Library-mode (ESM+CJS)
├── apps/
│   ├── base-app/                Original app, now importing from core
│   │   ├── src/
│   │   ├── package.json
│   │   └── vite.config.ts
│   └── my-app/                  Custom app created via /cs:create
│       ├── src/
│       │   ├── views/           Place custom pages here
│       │   ├── router/          Imports baseRoutes + extraRoutes
│       │   ├── App.vue
│       │   └── main.ts
│       ├── package.json         @my-vue-app/my-app
│       └── vite.config.ts
├── pnpm-workspace.yaml          packages/* + apps/*
└── package.json                 Root workspace config
```

---

## Architecture

CoreSmith follows a **3-layer architecture**:

```text
Layer 1: Plugin Manifest
  .claude-plugin/plugin.json  →  Claude Code
  gemini-extension.json       →  Gemini
  package.json                →  NPM distribution

Layer 2: Skills + Command Routing
  skills/<name>/SKILL.md      →  Canonical skills (single source of truth)
  .claude/skills/<name>/      →  Platform pointers (@include → canonical)
  .claude/commands/cs/*.md    →  Slash command routing

Layer 3: CLI Engine
  skills/scripts/cli.mjs      →  Node.js CLI (subcommand mode)
    ├── lib/state.mjs          State management (state.json read/write)
    ├── lib/analyzer.mjs       Phase 1: project scanning
    ├── lib/extractor.mjs      Phase 3: core package extraction
    └── lib/creator.mjs        Phase 4: custom app scaffolding
```

---

## Supported Platforms

| Platform | Skills | Commands | Install |
| --- | :----: | :------: | --- |
| Claude Code | ✅ | ✅ `/cs:*` | Plugin |
| Cursor | ✅ | ✅ `/cs:*` | Manual |
| Codex | ✅ | ✅ `/cs:*` | Manual |
| Qoder | ✅ | ✅ `/cs:*` | Manual |
| OpenCode | ✅ | ✅ `/cs:*` | Manual |
| Gemini CLI | ✅ | -- | Manual |
| Kimi | ✅ | -- | Manual |
| Trae | ✅ | -- | Manual |
| GitHub Copilot | ✅ | -- | Manual |

---

## Requirements

- **Node.js** >= 18
- **pnpm** (recommended) or npm/yarn
- **Vue 3 + TypeScript** project as the input
- An AI coding assistant (Claude Code, Cursor, Codex, etc.)

---

## FAQ

**Does CoreSmith modify my original source files?**
No. The extract phase copies files to `packages/core/` and creates `apps/base-app/`. Your original `src/` directory is preserved until you decide to remove it.

**Can I create multiple custom apps?**
Yes. Run `/cs:create <name>` multiple times. Each app is scaffolded under `apps/<name>/` and imports from the shared `packages/core`.

**What if my project uses Pinia / Vue Router / Element Plus?**
CoreSmith detects these during the scan phase and includes them in both the core package configuration and custom app scaffolding.

**Do I need pnpm?**
CoreSmith generates a `pnpm-workspace.yaml` for the monorepo. While pnpm is recommended, npm workspaces can also work with minor adjustments.

**What happens to my existing Git history?**
CoreSmith does not modify your Git history. Generated files are new additions. You can review the diff before committing.

**Can I use CoreSmith on an existing monorepo?**
CoreSmith is designed for transforming monolithic Vue3 projects. Running it on an existing monorepo is not recommended.

---

## Documentation

- [Usage Guide](docs/USAGE.md) -- Detailed usage with examples and CLI reference

---

## License

[MIT](LICENSE)
