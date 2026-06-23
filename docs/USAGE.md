# CoreSmith Usage Guide

A detailed guide to transforming your Vue3 monolith into a monorepo core-package architecture.

---

## Table of Contents

1. [Installation](#installation)
2. [First-Time Usage](#first-time-usage)
3. [Pipeline Phases](#pipeline-phases)
4. [Creating Multiple Custom Apps](#creating-multiple-custom-apps)
5. [Updating the Core Package](#updating-the-core-package)
6. [Configuration Reference](#configuration-reference)
7. [Troubleshooting](#troubleshooting)
8. [CLI Reference](#cli-reference)

---

## Installation

### Method 1: Plugin Install (Recommended for Claude Code)

```shell
npx agent-skill add core-smith
```

This registers CoreSmith with Claude Code, including skills, slash commands, and session hooks.

### Method 2: NPM Global Install

```shell
npm install -g core-smith-skill
```

The postinstall script automatically detects installed AI coding assistants (Claude Code, Cursor, Codex) and copies skills, commands, and hooks to each platform's config directory.

To uninstall:

```shell
npm uninstall -g core-smith-skill
```

The preuninstall script removes all CoreSmith files from platform directories.

### Method 3: Manual Install

```shell
git clone https://github.com/summer-xbw/core-smith.git
```

Then copy the skill files to your assistant's config directory:

| Platform    | Skills Destination       | Commands Destination         |
|-------------|--------------------------|------------------------------|
| Claude Code | `~/.claude/skills/`      | `~/.claude/commands/`        |
| Cursor      | `~/.cursor/skills/`      | `~/.cursor/commands/`        |
| Codex       | `~/.codex/skills/`       | `~/.codex/commands/`         |
| Gemini CLI  | `~/.gemini/skills/`      | N/A                          |
| Kimi        | `~/.kimi/skills/`        | N/A                          |

For Claude Code, you also need to set up the SessionStart hook. Create `~/.claude/hooks/hooks.json`:

```json
{
  "hooks": {
    "SessionStart": [
      {
        "matcher": "startup|clear|compact",
        "command": "node -e \"process.stdout.write(require('fs').readFileSync('<SKILLS_DIR>/using-coresmith/SKILL.md','utf8'))\""
      }
    ]
  }
}
```

Replace `<SKILLS_DIR>` with the absolute path to your skills directory.

---

## First-Time Usage

### Step 1: Navigate to your Vue3 project

```shell
cd /path/to/your-vue3-project
```

CoreSmith requires a Vue3 + TypeScript project with `src/`, `package.json`, and a bundler config (Vite preferred).

### Step 2: Scan the project

```shell
/cs:scan
```

This analyzes your project and detects:
- Source directories (`src/components/`, `src/stores/`, `src/utils/`, etc.)
- UI framework (Element Plus, Ant Design Vue, Naive UI, Vuetify, etc.)
- Router setup (Vue Router)
- State management (Pinia)
- Path aliases (`@` -> `src/`)
- TypeScript configuration
- Build tool (Vite, Webpack)

The scan writes its findings to a `.coresmith/scan.json` state file.

### Step 3: Confirm and configure

```shell
/cs:confirm
```

The agent presents the scan results and lets you choose which directories to extract into the core package. This phase is purely conversational -- no files are written until you confirm.

Common decisions:
- Which `src/` subdirectories belong in the shared core?
- Should the router config be included in core or stay in each app?
- Which stores are shared vs app-specific?

### Step 4: Extract the core package

```shell
/cs:extract
```

This creates the `packages/core/` directory with:
- Confirmed source files copied from `src/`
- A Vite library-mode build configuration
- Rewritten internal imports (cross-module references use package paths)
- `package.json` with name `@<project-name>/core`
- TypeScript declarations setup

### Step 5: Create the base app

```shell
/cs:create base-app
```

Scaffolds `apps/base-app/` with:
- Full Vue3 + Vite application setup
- Vue Router configuration (if detected)
- Pinia store setup (if detected)
- Imports from `packages/core` for shared modules
- Development server configuration with hot-reload for core

### Step 6: Verify and run

```shell
cd apps/base-app
pnpm install
pnpm dev
```

Your original `src/` directory is preserved. You can remove it once you've verified the new structure works correctly.

---

## Pipeline Phases

### Phase 1: Project Scan (`/cs:scan`)

**Purpose:** Analyze the Vue3 project to understand its structure, dependencies, and configuration.

**What it detects:**

| Detection Area     | Details                                                |
|--------------------|--------------------------------------------------------|
| Source directories | `components/`, `composables/`, `stores/`, `utils/`, `styles/`, `hooks/`, `types/`, `assets/` |
| UI Framework       | Element Plus, Ant Design Vue, Naive UI, Vuetify, PrimeVue |
| Router             | Vue Router presence and configuration file location    |
| State Management   | Pinia or Vuex detection                                |
| Path Aliases       | `@` -> `src/`, custom aliases from vite.config.ts      |
| TypeScript         | tsconfig.json analysis, compiler options               |
| Build Tool         | Vite (preferred) or Webpack                            |

**Output:** `.coresmith/scan.json` -- a structured JSON file with all detected configuration.

**Example scan.json:**

```json
{
  "projectName": "my-vue-app",
  "rootDir": "/path/to/my-vue-app",
  "sourceDir": "src",
  "detectedDirs": ["components", "composables", "stores", "utils", "styles"],
  "uiFramework": { "name": "element-plus", "version": "^2.4.0" },
  "router": { "detected": true, "configPath": "src/router/index.ts" },
  "stateManager": { "name": "pinia", "version": "^2.1.0" },
  "pathAliases": { "@": "src" },
  "typescript": { "detected": true },
  "buildTool": "vite",
  "packageManager": "pnpm"
}
```

### Phase 2: Configuration (`/cs:confirm`)

**Purpose:** Review scan results and select what to include in the core package.

**What you can customize:**
- Select/deselect source directories for extraction
- Decide whether router config goes to core or stays app-specific
- Choose which stores are shared vs app-specific
- Confirm the core package name (`@<project>/core`)

**Behavior:**
- Purely conversational -- no files written
- Agent presents a summary and asks for confirmation
- You can modify selections before proceeding
- Writes confirmed settings to `.coresmith/config.json`

### Phase 3: Core Extraction (`/cs:extract`)

**Purpose:** Create `packages/core/` with shared modules and library-mode build config.

**What gets created:**

```
packages/
  core/
    src/
      components/          Copied from src/components/
      composables/         Copied from src/composables/
      stores/              Copied from src/stores/
      utils/               Copied from src/utils/
      styles/              Copied from src/styles/
      index.ts             Barrel export file
    package.json           @<project>/core with exports map
    vite.config.ts         Library-mode build config
    tsconfig.json          TypeScript config for library output
```

**Import rewriting:**
- Internal cross-references between copied modules are rewritten to use relative paths within `packages/core/src/`
- The barrel `index.ts` exports all public APIs
- `package.json` `exports` field maps `.` and subpath imports

### Phase 4: Custom App Creation (`/cs:create <name>`)

**Purpose:** Scaffold a new app project that imports shared modules from `packages/core`.

**What gets created:**

```
apps/
  <name>/
    src/
      views/               App-specific views
      router/              App-specific routes (imports core routes if shared)
      App.vue              Root component
      main.ts              Entry point (imports from @<project>/core)
    index.html             HTML entry
    package.json           @<project>/<name> with core dependency
    vite.config.ts         Dev server config with core alias
    tsconfig.json          TypeScript config
```

**Automatic setup:**
- `vite.config.ts` includes an alias so `@<project>/core` resolves to `../../packages/core/src` during development
- Vue Router, Pinia, and UI framework are configured based on Phase 1 scan results
- `pnpm-workspace.yaml` and root `package.json` are created if they don't exist

---

## Creating Multiple Custom Apps

After extracting the core package, you can create as many custom apps as needed:

```shell
/cs:create admin-panel
/cs:create customer-portal
/cs:create mobile-companion
```

Each app:
- Lives under `apps/<name>/`
- Has its own `package.json`, `vite.config.ts`, and `tsconfig.json`
- Imports shared modules from `packages/core`
- Can have app-specific components, views, and routes
- Shares the same pnpm workspace for efficient dependency management

**Directory structure after multiple apps:**

```
my-vue-app/
  packages/
    core/                  Shared modules (one copy)
  apps/
    base-app/              Original app (migrated)
    admin-panel/           Custom app
    customer-portal/       Custom app
    mobile-companion/      Custom app
  pnpm-workspace.yaml     Workspace definition
  package.json             Root workspace config
```

---

## Updating the Core Package

When you modify shared modules in `packages/core/`, the changes propagate to all apps automatically:

1. **Development:** During `pnpm dev`, each app's Vite config aliases `@<project>/core` to the source directory, so changes are hot-reloaded immediately.

2. **Build:** Each app's build process resolves `@<project>/core` through the package exports, ensuring production builds use the correct compiled output.

3. **Adding new shared code:**
   - Add the module to `packages/core/src/`
   - Export it from `packages/core/src/index.ts`
   - Import it in any app: `import { MyModule } from '@<project>/core'`

4. **Breaking changes:**
   - Update the module in `packages/core/src/`
   - Each consuming app will see TypeScript errors at the import sites
   - Fix each app individually

---

## Configuration Reference

CoreSmith stores its state in a `.coresmith/` directory at the project root.

### state.json

The main state file tracks the full pipeline state.

| Field               | Type     | Description                                           |
|---------------------|----------|-------------------------------------------------------|
| `projectName`       | `string` | NPM-compatible package name derived from project dir  |
| `rootDir`           | `string` | Absolute path to the project root                     |
| `sourceDir`         | `string` | Relative path to the source directory (default: `src`)|
| `corePackage`       | `object` | Core package configuration                            |
| `corePackage.name`  | `string` | NPM package name (e.g., `@my-app/core`)               |
| `corePackage.path`  | `string` | Relative path to core package (default: `packages/core`)|
| `corePackage.dirs`  | `string[]` | Directories extracted into core                     |
| `apps`              | `object[]` | List of created custom apps                          |
| `apps[].name`       | `string` | App name                                              |
| `apps[].path`       | `string` | Relative path to app (e.g., `apps/admin-panel`)       |
| `phase`             | `string` | Current pipeline phase: `scanned`, `confirmed`, `extracted`, `created` |
| `createdAt`         | `string` | ISO timestamp of initial scan                         |
| `updatedAt`         | `string` | ISO timestamp of last modification                    |

### scan.json

Scan results from Phase 1. See [Phase 1: Project Scan](#phase-1-project-scan-csscan) for the full schema.

### config.json

Confirmed configuration from Phase 2.

| Field           | Type       | Description                              |
|-----------------|------------|------------------------------------------|
| `includedDirs`  | `string[]` | Directories selected for core extraction |
| `excludedDirs`  | `string[]` | Directories excluded from extraction     |
| `routerStrategy`| `string`   | `shared` or `per-app`                    |
| `storeStrategy` | `string`   | `shared` or `per-app`                    |

---

## Troubleshooting

### "No Vue3 project detected"

CoreSmith looks for `package.json` with a `vue` dependency and `src/` directory. Make sure you are in the project root.

```shell
# Verify you're in the right directory
ls package.json src/
```

### "Vite config not found"

CoreSmith expects a Vite configuration file. If you use Webpack, CoreSmith will attempt to detect it but Vite is strongly recommended.

### "Core package already exists"

If `packages/core/` already exists, CoreSmith will refuse to overwrite it. Remove or rename it first:

```shell
mv packages/core packages/core.bak
```

### "pnpm workspace not detected"

CoreSmith generates `pnpm-workspace.yaml` during Phase 4. If you use npm or yarn workspaces, you may need to adjust the workspace configuration manually.

### "Import resolution errors after extraction"

This usually means an import path was not correctly rewritten. Check:
1. The import in the consuming file
2. The exports map in `packages/core/package.json`
3. The alias configuration in the app's `vite.config.ts`

### "TypeScript errors in apps"

Make sure each app's `tsconfig.json` includes the core package path in its `paths` or `references` configuration.

### "Hot reload not working for core changes"

Verify that the app's `vite.config.ts` has the correct alias pointing to `packages/core/src` (not the compiled output).

---

## CLI Reference

CoreSmith's CLI engine can be used directly without an AI assistant. All commands are run via Node.js.

### Prerequisites

```shell
cd /path/to/your-vue3-project
```

### Commands

#### `analyze` -- Phase 1: Scan

```shell
node <skills-dir>/scripts/cli.mjs analyze
```

Scans the current directory and writes `.coresmith/scan.json`.

#### `extract` -- Phase 3: Extract Core

```shell
node <skills-dir>/scripts/cli.mjs extract --config .coresmith/config.json
```

Creates `packages/core/` based on the confirmed configuration.

#### `create` -- Phase 4: Create App

```shell
node <skills-dir>/scripts/cli.mjs create <app-name>
```

Scaffolds a new app under `apps/<app-name>/`.

### Options

| Option            | Description                          | Commands       |
|-------------------|--------------------------------------|----------------|
| `--config <path>` | Path to config JSON                  | `extract`      |
| `--output <path>` | Custom output directory              | `extract`      |
| `--name <name>`   | Override project name                | `create`       |
| `--dry-run`       | Preview actions without writing      | `extract`, `create` |
| `--verbose`       | Show detailed output                 | All            |
| `--help`          | Show command help                    | All            |

### State Files

All state is stored in `.coresmith/` at the project root:

```
.coresmith/
  scan.json       Phase 1 output (project analysis)
  config.json     Phase 2 output (confirmed settings)
  state.json      Full pipeline state tracking
```

---

## Further Reading

- [README.md](../README.md) -- Project overview and quick start
- [CHANGELOG.md](CHANGELOG.md) -- Version history
