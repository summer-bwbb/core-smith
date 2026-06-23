# core-smith

[![Agent Skill](https://img.shields.io/badge/Agent-Skill-6366f1)](SKILL.md)
[![Vue3](https://img.shields.io/badge/Vue-3.x-42b883)](https://vuejs.org/)
[![Monorepo](https://img.shields.io/badge/Monorepo-pnpm-85ea2d)](https://pnpm.io/workspaces)
[![Version](https://img.shields.io/badge/version-0.0.1-blue)](metadata.json)
[![Platforms](https://img.shields.io/badge/platforms-9-8b5cf6)](docs/INSTALL.md)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![GitHub](https://img.shields.io/badge/GitHub-summer--xbw/core--smith-181717?logo=github)](https://github.com/summer-xbw/core-smith)

---

## What is CoreSmith

**CoreSmith** is an **Agent Skill** that transforms Vue3 + TypeScript monolithic projects into a **monorepo core-package architecture**. It extracts shared modules into `packages/core`, scaffolds `apps/base-app` with full Vue3 setup, and supports creating custom app projects that import from the core package.

The skill runs a **4-phase pipeline** -- scan, confirm, extract, create -- each phase is a separate sub-skill with its own slash command, giving you fine-grained control over the transformation.

---

## Quick Start

Choose one of three installation methods:

| Method | Command | Best For |
|--------|---------|----------|
| **Plugin** (Claude Code) | `npx agent-skill add core-smith` | Claude Code users |
| **NPM** | `npm install -g core-smith-skill` | Cross-platform, auto-updates |
| **Manual** | `git clone https://github.com/summer-xbw/core-smith.git && cp -r core-smith/skills/* ~/.claude/skills/` | Custom setups, offline |

Then navigate to your Vue3 project and run:

```shell
/cs:scan
```

---

## Usage

The pipeline works as a single natural-language request -- just say "extract core package from my Vue3 project" and the agent will chain through all phases automatically.

**Step-by-step with slash commands:**

```shell
/cs:scan             Scan project structure and detect configuration
/cs:confirm          Review scan results and configure extraction settings
/cs:extract          Extract core package from the project
/cs:create my-app    Scaffold a new custom app that imports from core
/cs:help             Show detailed usage instructions
```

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

1. **Scan** -- Analyzes your project: detects source directories, UI framework (Element Plus, Ant Design Vue, Naive UI, etc.), router setup, path aliases, and existing configuration files.

2. **Confirm** -- You review the scan results and select which directories to include in the core package. Purely conversational -- no files are written.

3. **Extract** -- Creates `packages/core/` with confirmed source files, sets up Vite library-mode build configuration, rewrites internal imports, and generates `packages/core/package.json` with a `@<project>/core` name.

4. **Create** -- Scaffolds a new app project under `apps/<name>/` with full Vue3 setup (Vite, Vue Router, Pinia if detected), importing shared modules from `packages/core`.

---

## Architecture

CoreSmith follows a 3-layer architecture:

```
Plugin Manifest (platform integration)
    |
    v
Skills Layer (sub-skill definitions + slash commands)
    |
    v
CLI Engine (cli.mjs -> state.mjs + analyzer/extractor/creator modules)
```

- **Plugin Manifest** -- Registers with AI coding platforms via `.claude-plugin/`, `.gemini/`, `.github/`, etc.
- **Skills Layer** -- `SKILL.md` files with frontmatter for each phase (`cs-scan`, `cs-confirm`, `cs-extract`, `cs-create`, `cs-help`, `using-coresmith`)
- **CLI Engine** -- Node.js CLI with subcommand routing (`analyze`, `extract`, `create`), state management, and modular pipeline

---

## Supported Platforms

Nine AI coding platforms are supported. See [docs/INSTALL.md](docs/INSTALL.md) for setup per platform.

| Platform | Directory | Slash Commands | Install Method |
|----------|-----------|----------------|---------------|
| Claude Code | `.claude-plugin/` | Full | Plugin |
| Cursor | `.cursor/` | Full | Manual |
| Codex | `.codex/` | Full | Manual |
| Qoder | `.qoder/` | -- | Manual |
| OpenCode | `.opencode/` | -- | Manual |
| Trae | `.trae/` | -- | Manual |
| Kimi | `.kimi/` | -- | Manual |
| Gemini CLI | `.gemini/` | -- | Manual |
| Copilot CLI | `.github/` | -- | Manual |

---

## What Gets Generated

**Before (monolith):**

```
my-vue-app/
+-- src/
|   +-- components/        Shared UI components
|   +-- composables/       Shared composables
|   +-- stores/            Pinia stores
|   +-- utils/             Utility functions
|   +-- styles/            Global styles
|   +-- router/            Vue Router config
|   +-- App.vue            Root component
|   +-- main.ts            Entry point
+-- vite.config.ts
+-- package.json
```

**After (monorepo):**

```
my-vue-app/
+-- packages/
|   +-- core/                Extracted shared modules
|       +-- src/
|       |   +-- components/
|       |   +-- composables/
|       |   +-- stores/
|       |   +-- utils/
|       |   +-- styles/
|       +-- package.json     @my-vue-app/core
|       +-- vite.config.ts   Library-mode build
+-- apps/
|   +-- base-app/            Original app, now importing from core
|   +-- custom-app/          New app created via /cs:create
|       +-- src/
|       +-- package.json     @my-vue-app/custom-app
|       +-- vite.config.ts
+-- pnpm-workspace.yaml      Workspace definition
+── package.json              Root workspace config
```

---

## Requirements

- **Node.js** >= 18
- **pnpm** (recommended) or npm/yarn
- **Vue 3 + TypeScript** project as the input
- An AI coding assistant (Claude Code, Cursor, Codex, etc.)

---

## FAQ

**Does CoreSmith modify my original source files?**
No. The extract phase copies files to `packages/core/` and creates a new `apps/base-app/` that imports from core. Your original `src/` directory is preserved until you decide to remove it.

**Can I create multiple custom apps?**
Yes. Run `/cs:create <name>` multiple times with different names. Each app is scaffolded under `apps/<name>/` and imports from the shared `packages/core`.

**What if my project uses Pinia / Vue Router / Element Plus?**
CoreSmith detects these during the scan phase and includes them in both the core package configuration and custom app scaffolding.

**Do I need pnpm?**
CoreSmith generates a `pnpm-workspace.yaml` for the monorepo. While pnpm is recommended, npm workspaces can also work with minor adjustments to the generated config.

**What happens to my existing Git history?**
CoreSmith does not modify your Git history. Generated files are new additions. You can review the diff before committing.

**Can I use CoreSmith on a project that is already a monorepo?**
CoreSmith is designed for transforming monolithic Vue3 projects. Running it on an existing monorepo is not recommended and may produce unexpected results.

---

## Documentation

- [Installation Guide](docs/INSTALL.md) -- Per-platform setup instructions
- [Usage Guide](docs/USAGE.md) -- Detailed usage with examples
- [Changelog](docs/CHANGELOG.md) -- Version history

---

## License

[MIT](LICENSE)
