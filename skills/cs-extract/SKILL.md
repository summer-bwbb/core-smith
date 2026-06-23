---
name: cs-extract
description: Phase 3 of CoreSmith — extract core package from the Vue3 project. Copies directories, rewrites imports, generates configuration files, and creates the monorepo structure.
---

# cs-extract — Phase 3: Core Package Extraction

Execute the core package extraction from the Vue3 project. This is the third phase of the CoreSmith pipeline. It copies confirmed directories into a `packages/core/` structure, rewrites imports, and generates the monorepo configuration files.

## Purpose

Execute the core package extraction. The CLI handles all file operations — copying directories, rewriting import paths, generating package.json, tsconfig.json, and vite.config for the core package. The Agent only reads the script output summary.

## Pre-check: Verify State

Before running extraction, verify that state.json contains the required confirmed settings:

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
# Verify confirmedDirs exists and is non-empty
CONFIRMED_DIRS=$(jq -r '.confirmedDirs // [] | length' "$STATE_FILE")
PACKAGE_NAME=$(jq -r '.packageName // ""' "$STATE_FILE")

if [ "$CONFIRMED_DIRS" = "0" ] || [ -z "$PACKAGE_NAME" ]; then
  echo "ERROR: Missing confirmed settings."
  echo "  confirmedDirs: $CONFIRMED_DIRS entries"
  echo "  packageName: ${PACKAGE_NAME:-<missing>}"
  echo "Please run cs-confirm first."
  exit 1
fi
```

If the pre-check fails:
- Report which fields are missing.
- Prompt: "Please run cs-confirm to confirm your configuration before extraction."
- Do not proceed.

---

## Process

### Step 1: Locate the CoreSmith CLI

Resolve the path to `skills/scripts/cli.mjs` (same logic as cs-scan).

### Step 2: Run the extract command

```bash
cd "<project-root>" && node "<CORESMITH_CLI>" extract --state "<STATE_FILE>"
```

The CLI will:
- Create the `packages/core/` directory structure
- Copy confirmed directories from the original project
- Rewrite import paths (e.g., `@/components/` → `@company/core/components/`)
- Generate `packages/core/package.json` with the confirmed package name
- Generate `packages/core/tsconfig.json` with proper path mappings
- Generate `packages/core/vite.config.ts` with alias configuration
- Create or update the root `pnpm-workspace.yaml`
- Update the root `package.json` with workspace configuration

**Read the output summary only.** Look for the `EXTRACT_COMPLETE` marker in the script output.

### Step 3: Display extraction summary

After the CLI completes, display the results:

```
## Extraction Complete

- **Core package:** packages/core/
- **Package name:** @company/core
- **Extracted directories:** 5
  - packages/core/components/
  - packages/core/utils/
  - packages/core/api/
  - packages/core/assets/
  - packages/core/public/

### Generated Files

| File | Purpose |
|------|---------|
| packages/core/package.json | Core package manifest |
| packages/core/tsconfig.json | TypeScript configuration |
| packages/core/vite.config.ts | Vite build configuration |
| pnpm-workspace.yaml | Workspace definition |
| package.json (updated) | Root package with workspace config |

### Import Rewrites

Original pattern: `@/components/...`
New pattern: `@company/core/components/...`

Core package extracted. Run cs-create to create a custom app, or start using the monorepo.
```

### Step 4: Update state.json

After successful extraction, add the extraction timestamp to state:

```bash
date -u +"%Y-%m-%dT%H:%M:%SZ" 2>/dev/null || python3 -c "from datetime import datetime,timezone; print(datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'))" 2>/dev/null || echo "unknown-timestamp"
```

Add `extractedAt` to state.json:

```json
{
  "extractedAt": "2026-06-23T10:10:00Z"
}
```

### Step 5: Prompt next step

```
Core package extracted. Run cs-create to create a custom app, or start using the monorepo.
```

---

## Context Safety

- **Agent only reads the script output summary.** Never read business source code or extracted files.
- **The CLI handles all file operations.** Copying, rewriting imports, generating configs — all happen inside the Node.js scripts.
- **Display only high-level results.** Directory counts, generated file lists, and rewrite patterns. Never display file contents.
- **Keep the summary under 1KB.** No raw source code or configuration file contents in the display.

## Error Recovery

| Error | Recovery Action |
|-------|----------------|
| State file missing | Prompt: "No state file found. Please run cs-scan and cs-confirm first." |
| Missing confirmedDirs | Prompt: "No confirmed directories. Please run cs-confirm first." |
| Missing packageName | Prompt: "No package name set. Please run cs-confirm first." |
| CLI execution error | Report the error message from the CLI output. Common causes: permission denied, disk space, invalid paths. |
| Partial extraction failure | Report which directories succeeded and which failed. Prompt: "Some directories could not be extracted. Review the errors above and retry?" |
| Destination already exists | If `packages/core/` already exists, the CLI may prompt for overwrite confirmation. Report and ask the user. |
