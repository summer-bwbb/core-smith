# core-smith

[![Agent Skill](https://img.shields.io/badge/Agent-Skill-6366f1)](SKILL.md)
[![Vue3](https://img.shields.io/badge/Vue-3.x-42b883)](https://vuejs.org/)
[![Monorepo](https://img.shields.io/badge/Monorepo-pnpm-85ea2d)](https://pnpm.io/workspaces)
[![Version](https://img.shields.io/badge/version-0.0.1-blue)](metadata.json)
[![Platforms](https://img.shields.io/badge/platforms-9-8b5cf6)](docs/INSTALL.md)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)

---

### Overview

**CoreSmith** is an **Agent Skill** that transforms Vue3 + TypeScript monolithic projects into a Monorepo core-package architecture. It generates a `packages/core` with extracted shared modules and a `apps/base-app` with full Vue3 scaffolding, and supports creating custom app projects that inherit from the core package.

The skill uses a **4-phase pipeline**: scan, confirm, extract, create -- each phase is a separate sub-skill with its own slash command, giving you fine-grained control over the transformation process.

### Installation

Choose one of three methods:

| Method | Command | Best For |
|--------|---------|----------|
| **Plugin** (Claude Code) | `claude plugins install core-smith` | Claude Code users |
| **NPM** | `npm install -g core-smith-skill` | Cross-platform, auto-updates |
| **Manual** | `git clone https://github.com/summer-xbw/core-smith.git && cp -r core-smith/skills/* ~/.claude/skills/` | Custom setups, offline |

See [docs/INSTALL.md](docs/INSTALL.md) for detailed per-platform instructions.

### Pipeline

The core transformation follows a 4-phase pipeline:

| Phase | Sub-skill | Command | Purpose |
|-------|-----------|---------|---------|
| 1 | `cs-scan` | `/cs:scan` | Scan existing project structure, detect dirs, UI framework, router, aliases |
| 2 | `cs-confirm` | `/cs:confirm` | Review scan results, select dirs for core package extraction |
| 3 | `cs-extract` | `/cs:extract` | Extract confirmed dirs into packages/core with Vite library-mode build |
| 4 | `cs-create` | `/cs:create <name>` | Scaffold a new custom app project that imports from core |

### Usage

**Full pipeline (natural language):**

Just say "extract core package from my Vue3 project" and the agent will chain through all phases automatically.

**Step-by-step with slash commands:**

```
/cs:scan             -- Scan project, show detected structure
/cs:confirm          -- Review and select dirs for extraction
/cs:extract          -- Extract core package
/cs:create my-app    -- Create a custom app project
/cs:help             -- Show detailed usage instructions
```

### Supported Platforms

Nine AI coding platforms are supported. See [docs/INSTALL.md](docs/INSTALL.md) for setup per platform.

| Platform | Directory | Install Method |
|----------|-----------|---------------|
| Claude Code | `.claude-plugin/` | Plugin |
| Cursor | `.cursor/` | Manual |
| Codex | `.codex/` | Manual |
| Qoder | `.qoder/` | Manual |
| OpenCode | `.opencode/` | Manual |
| Trae | `.trae/` | Manual |
| Kimi | `.kimi/` | Manual |
| Gemini CLI | `.gemini/` | Manual |
| Copilot CLI | `.github/` | Manual |

### Architecture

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

- **Plugin Manifest** -- Registers with AI coding platforms (Claude Code, Gemini, etc.)
- **Skills Layer** -- SKILL.md files with frontmatter for each sub-skill phase
- **CLI Engine** -- Node.js CLI with subcommand routing, state management, and module pipeline

### File Structure

```
core-smith/
+-- SKILL.md                          <- Core skill entry point (pipeline overview)
+-- README.md                         <- This file
+-- AGENTS.md                         <- Agent entry point
+-- GEMINI.md                         <- Gemini CLI entry point
+-- metadata.json                     <- Skill metadata
+-- package.json                      <- NPM package definition
+-- gemini-extension.json             <- Gemini extension manifest
+-- LICENSE                           <- MIT License
+-- docs/                             <- Documentation
|   +-- INSTALL.md                    <- Per-platform installation guide
|   +-- USAGE.md                      <- Detailed usage guide
|   +-- CHANGELOG.md                  <- Version history
+-- skills/                           <- Sub-skills
|   +-- cs-scan/SKILL.md              <- Phase 1: Project scanning
|   +-- cs-confirm/SKILL.md           <- Phase 2: Directory selection
|   +-- cs-extract/SKILL.md           <- Phase 3: Core extraction
|   +-- cs-create/SKILL.md            <- Phase 4: Custom app scaffolding
|   +-- cs-help/SKILL.md              <- Help and usage info
|   +-- using-coresmith/SKILL.md      <- Meta-instruction for Agent discovery
|   +-- scripts/                      <- CLI engine
|       +-- cli.mjs                   <- CLI entry point
|       +-- lib/                      <- Core modules
|           +-- state.mjs             <- State management
|           +-- analyzer.mjs          <- Project analyzer
|           +-- extractor.mjs         <- Core extractor
|           +-- creator.mjs           <- App creator
+-- .claude-plugin/                   <- Claude Code plugin manifest
+-- [platform directories]            <- .cursor/, .codex/, .gemini/, etc.
```

### Documentation

- [Installation Guide](docs/INSTALL.md) -- Per-platform setup instructions
- [Usage Guide](docs/USAGE.md) -- Detailed usage with examples
- [Changelog](docs/CHANGELOG.md) -- Version history
