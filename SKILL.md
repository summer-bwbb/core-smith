---
name: core-smith
description: Transform Vue3 monolith projects into Monorepo core-package architecture (packages/core + apps/base-app). Use when user asks to "extract core package", "create monorepo", "scaffold custom app", "split Vue project", or mentions CoreSmith.
---

# CoreSmith

Transform a Vue3 + TypeScript monolithic project into a Monorepo core-package architecture, and scaffold custom app projects that inherit from the core package.

## Quick Start

| Command | Purpose |
|---------|---------|
| `/cs:scan` | Scan existing project structure |
| `/cs:extract` | Extract core package |
| `/cs:create <name>` | Create custom app |
| `/cs:help` | Show usage instructions |

Or invoke sub-skills directly: `cs-scan`, `cs-confirm`, `cs-extract`, `cs-create`, `cs-help`.

## Pipeline

```
cs-scan -> cs-confirm -> cs-extract -> cs-create
  scan      confirm      extract      scaffold
```

Just say "extract core package from my Vue3 project" and the agent will chain through all phases automatically.
