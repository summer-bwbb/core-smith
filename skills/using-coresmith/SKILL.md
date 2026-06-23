---
name: using-coresmith
description: Meta-instruction entry point that teaches the Agent how to discover and invoke cs-scan, cs-confirm, cs-extract, cs-create, and cs-help sub-skills via the Skill tool. Use when the user mentions "extract core package", "create monorepo", "scaffold custom app", "split Vue project", or references CoreSmith.
---

# Using CoreSmith

You are an agent equipped with the `CoreSmith` skill suite. This skill teaches you how to discover, chain, and invoke the individual `cs-*` sub-skills using the `Skill` tool to extract a reusable core package from an existing Vue3 project and scaffold custom app projects on top of it.

## When to Engage

Invoke this skill's pipeline whenever the user asks to:

- "extract core package" / "extract a core package from my project"
- "create monorepo" / "convert my project to a monorepo"
- "scaffold custom app" / "create a new app that uses the core package"
- "split Vue project" / "split my Vue3 project into core + apps"
- "Vue3 monorepo" / "set up a Vue3 monorepo structure"
- References CoreSmith in any form

## Sub-skill Architecture

The pipeline is split into four phases plus a help command. **Invoke each via the `Skill` tool** using the skill name shown below:

| Sub-skill | Phase | Purpose | Trigger |
|-----------|-------|---------|---------|
| `cs-scan` | Phase 1 | Scan project structure, detect framework, router, package manager | User provides or identifies a Vue3 project root |
| `cs-confirm` | Phase 2 | Display analysis, collect user confirmation on package name and directories | After scan completes |
| `cs-extract` | Phase 3 | Extract core package, rewrite imports, generate monorepo structure | After confirmation |
| `cs-create` | Phase 4 | Scaffold a new custom app linked to the core package | After extraction (optional, repeatable) |
| `cs-help` | Help | Display commands, usage examples, and FAQ | User asks "how do I use this" or types `/cs:help` |

**Discovering sub-skills:** Use the `Skill` tool with the sub-skill name:

- `Skill(skill: "cs-scan")`
- `Skill(skill: "cs-confirm")`
- `Skill(skill: "cs-extract")`
- `Skill(skill: "cs-create")`
- `Skill(skill: "cs-help")`

Each sub-skill is a standalone instruction set that can be invoked independently or chained via shared state.

## Pipeline Flow

```
User input ("extract core package from my Vue3 project")
         │
         ▼
   ┌──────────────┐
   │  cs-scan      │  ← Detect project root, run CLI analyze
   │  Phase 1      │     Write analysis to state.json
   └──────┬───────┘
          │ analysis results written to state
          ▼
   ┌──────────────┐
   │  cs-confirm   │  ← Display results table, collect user input
   │  Phase 2      │     Confirm package name, dirs, router type
   └──────┬───────┘
          │ confirmed settings written to state
          ▼
   ┌──────────────┐
   │  cs-extract   │  ← Run CLI extract, generate monorepo structure
   │  Phase 3      │     Core package created under packages/
   └──────┬───────┘
          │ extraction complete
          ▼
   ┌──────────────┐
   │  cs-create    │  ← Run CLI create, scaffold custom app
   │  Phase 4      │     App created under apps/<name>/
   └──────────────┘
          │
          ▼
      Monorepo ready: packages/core + apps/<name> + apps/<name2>...
```

## Cross-phase State

All sub-skills share state via a JSON file. The state file is located at:

- **Linux/macOS:** `/tmp/coresmith/state.json`
- **Windows (Git Bash):** `/tmp/coresmith/state.json`
- **Windows (cmd/PowerShell):** `%TEMP%/coresmith/state.json`
- **Fallback:** `<project-root>/.coresmith/state.json`

State schema:
```json
{
  "projectRoot": "/home/user/my-vue3-app",
  "analyzedAt": "2026-06-23T10:00:00Z",
  "directories": { "src": true, "public": true },
  "uiFramework": "element-plus",
  "routerType": "vue-router",
  "packageManager": "pnpm",
  "packageName": "@company/core",
  "confirmedDirs": ["src/components", "src/utils"],
  "confirmedAt": "2026-06-23T10:05:00Z",
  "extractedAt": "2026-06-23T10:10:00Z",
  "createdAt": "2026-06-23T10:15:00Z"
}
```

Each sub-skill reads from and writes to this state file. If the state file does not exist or is invalid, prompt the user rather than erroring. A missing or stale state file means the pipeline needs to start from an earlier phase.

## Context Safety Rules

These rules protect the Agent from consuming excessive context with business source code:

1. **Never read business source code into Agent context.** The CLI scripts handle all file operations (copying, rewriting imports, generating configs). The Agent only reads script output summaries.
2. **Use `ls` and `grep` only for quick directory checks** (e.g., confirming a directory exists). Never `cat` or `Read` application source files.
3. **Keep summaries under 1KB.** Display only the high-level analysis results — detected framework, router type, directory list — never raw file contents.
4. **Node.js scripts handle all file operations.** The CLI (`skills/scripts/cli.mjs`) is the single point of contact with the filesystem for reading, copying, and transforming project files.

## Invocation Strategy

1. **Full pipeline (user wants to extract core package):** Invoke `cs-scan`, then `cs-confirm`, then `cs-extract`, then optionally `cs-create`, passing state through the state file.
2. **Create additional app (extraction already done):** If state.json shows extraction is complete, skip directly to `cs-create`.
3. **Help request:** Invoke `cs-help` and display its content.
4. **Resume partial pipeline:** If state.json exists with analysis but no confirmation, start from `cs-confirm`. If confirmed but not extracted, start from `cs-extract`.

## Natural Language Pipeline

Just say "extract core package from my Vue3 project" and the agent will chain through all phases automatically: scan the project, present findings for confirmation, extract the core package, and optionally scaffold a custom app. No manual sub-skill invocation needed.

## Dependency Requirements

All sub-skills verify runtime dependencies before execution:

- `node` >= 18 (required for CLI scripts)
- `pnpm` (preferred package manager; npm/yarn supported with limitations)

If dependencies are missing, report which tool is needed and suggest installation.

## Example Interaction

```
User: "Extract the core package from my Vue3 project at ./my-app"

Agent:
  1. Invokes cs-scan → analyzes project structure, writes state.json
  2. Invokes cs-confirm → displays analysis table, asks for confirmation
  → User confirms: package name "@company/core", dirs: components, utils, router: vue-router
  3. Invokes cs-extract → creates packages/core/ with extracted code
  → User: "Yes, create an app too"
  4. Invokes cs-create → scaffolds apps/vip-client/ linked to @company/core
```
