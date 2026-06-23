---
name: cs-create
description: Phase 4 of CoreSmith — scaffold a new custom app project that links to the core package. Generates directory structure, config files, and router assembly.
---

# cs-create — Phase 4: Custom App Scaffolding

Scaffold a new custom app project under `apps/<name>/` that links to the extracted core package. This is the fourth phase of the CoreSmith pipeline. It can be run multiple times to create additional custom apps.

## Purpose

Create a custom app under `apps/<name>/`. The app imports and re-exports components from the core package (`@company/core`), providing a thin application shell with its own pages, routes, and configuration.

## Pre-check: Verify State

Before scaffolding an app, verify that state.json indicates extraction is complete:

```bash
STATE_FILE=""
if [ -f /tmp/coresmith/state.json ]; then
  STATE_FILE="/tmp/coresmith/state.json"
elif [ -f .coresmith/state.json ]; then
  STATE_FILE=".coresmith/state.json"
fi
```

Check for required fields:

```bash
PACKAGE_NAME=$(jq -r '.packageName // ""' "$STATE_FILE")
EXTRACTED_AT=$(jq -r '.extractedAt // ""' "$STATE_FILE")

if [ -z "$PACKAGE_NAME" ]; then
  echo "ERROR: No package name in state. Please run cs-confirm first."
  exit 1
fi

if [ -z "$EXTRACTED_AT" ]; then
  echo "WARNING: Extraction not recorded in state. The core package may not exist yet."
  echo "Please run cs-extract first, or confirm the core package exists at packages/core/."
fi
```

If the pre-check fails:
- If `packageName` is missing: prompt the user to run cs-confirm.
- If `extractedAt` is missing but `packages/core/` exists on disk: warn but allow proceeding.
- If neither exists: prompt the user to run cs-extract first.

---

## Process

### Step 1: Ask user for the app name

If the user has not already provided an app name, ask:

```
What should the app be called? (e.g., vip-client, customer-a, admin-panel)
```

Validate the app name:
- Must be a valid directory name (no spaces, special characters)
- Must not already exist under `apps/`
- Should follow kebab-case convention

```bash
# Check if app already exists
if [ -d "<project-root>/apps/<app-name>" ]; then
  echo "ERROR: App directory already exists: apps/<app-name>"
  echo "Choose a different name or remove the existing directory."
fi
```

### Step 2: Run the create command

```bash
cd "<project-root>" && node "<CORESMITH_CLI>" create --state "<STATE_FILE>" --name "<app-name>"
```

The CLI will:
- Create the `apps/<name>/` directory structure
- Generate `apps/<name>/package.json` with a dependency on the core package
- Generate `apps/<name>/src/App.vue` as the application shell
- Generate `apps/<name>/src/main.ts` with router and plugin setup
- Generate `apps/<name>/src/router/index.ts` assembling routes from the core package
- Generate `apps/<name>/vite.config.ts` with workspace-aware configuration
- Generate `apps/<name>/tsconfig.json` extending the core package config
- Run `pnpm install` to link the workspace dependency

**Read the output summary only.** Look for the `CREATE_COMPLETE` marker in the script output.

### Step 3: Display creation summary

After the CLI completes, display the results:

```
## Custom App Created

- **App name:** <app-name>
- **Directory:** apps/<app-name>/
- **Core package:** @company/core (linked via workspace)

### Generated Files

| File | Purpose |
|------|---------|
| apps/<name>/package.json | App manifest with core dependency |
| apps/<name>/src/App.vue | Application shell |
| apps/<name>/src/main.ts | Entry point with router setup |
| apps/<name>/src/router/index.ts | Route assembly from core |
| apps/<name>/vite.config.ts | Vite configuration |
| apps/<name>/tsconfig.json | TypeScript configuration |

### Startup Commands

  cd apps/<name>
  pnpm dev
```

### Step 4: Update state.json

After successful creation, add the creation record to state. For the first app:

```json
{
  "createdAt": "2026-06-23T10:15:00Z",
  "apps": ["<app-name>"]
}
```

For subsequent apps, append to the `apps` array:

```json
{
  "apps": ["vip-client", "customer-a"]
}
```

### Step 5: Prompt for additional apps

```
App "<app-name>" is ready. Would you like to create another custom app?
```

If yes, repeat from Step 1. If no, display the final monorepo structure:

```
## Monorepo Structure

  <project-root>/
  ├── packages/
  │   └── core/          ← @company/core (shared package)
  ├── apps/
  │   └── <name>/        ← Custom app
  ├── pnpm-workspace.yaml
  └── package.json

Run `cd apps/<name> && pnpm dev` to start developing.
```

---

## Context Safety

- **Agent only reads the script output summary.** Never read business source code or generated files.
- **The CLI handles all file operations.** Directory creation, template generation, dependency linking — all happen inside the Node.js scripts.
- **Display only high-level results.** App name, directory, generated file list, and startup commands.
- **Keep the summary under 1KB.** No file contents in the display.

## Note: Repeatable

This command can be run multiple times to create additional custom apps. Each app:
- Gets its own directory under `apps/<name>/`
- Links to the same core package via workspace dependency
- Has independent routing, pages, and configuration
- Can be developed and deployed independently

## Error Recovery

| Error | Recovery Action |
|-------|----------------|
| State file missing | Prompt: "No state file found. Please run cs-scan and cs-confirm first." |
| Core package not extracted | Prompt: "Core package not found at packages/core/. Please run cs-extract first." |
| App name already exists | Report: "App `<name>` already exists at apps/<name>/. Choose a different name." |
| Invalid app name | Report: "Invalid app name. Use lowercase letters, numbers, and hyphens only (e.g., vip-client)." |
| pnpm install failure | Report the error. Common causes: network issues, pnpm not installed. Suggest running `pnpm install` manually. |
| CLI execution error | Report the error message from the CLI output. |
