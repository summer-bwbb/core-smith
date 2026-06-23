---
name: cs-scan
description: Phase 1 of CoreSmith — scan an existing Vue3 project structure, detect directories, UI framework, alias pattern, router type, and package manager. Writes analysis results to state.json.
---

# cs-scan — Phase 1: Project Scan

Scan a Vue3 project and detect its structure, framework, configuration, and conventions. This is the first phase of the CoreSmith pipeline. After successful completion, the shared state file is written with analysis results, and the pipeline proceeds to `cs-confirm` (Phase 2).

## Purpose

Scan the target Vue3 project and write analysis to state.json. The analysis covers directory structure, UI framework detection, router type identification, and package manager detection.

## Pre-flight: Dependency Check

Before any operation, verify runtime dependencies:

```bash
# Check Node.js >= 18
node --version 2>/dev/null || { echo "ERROR: Node.js is not installed. Please install Node.js >= 18."; exit 1; }

# Verify node version is >= 18
NODE_VERSION=$(node -e "console.log(process.versions.node.split('.')[0])")
[ "$NODE_VERSION" -ge 18 ] || { echo "ERROR: Node.js >= 18 required. Found: $(node --version)"; exit 1; }
```

## State File

Location (platform-appropriate):
- **Linux/macOS:** `/tmp/coresmith/state.json`
- **Windows:** `/tmp/coresmith/state.json` (Git Bash) or `%TEMP%\coresmith\state.json`
- **Fallback:** `<project-root>/.coresmith/state.json`

This phase WRITES the state file. If a state file already exists from a previous session, overwrite it with fresh data.

## Process

### Step 1: Determine the target project root

Ask the user for the Vue3 project root path. If a path was already provided in the user's message, use it directly.

Verify the path exists and contains a Vue3 project:

```bash
# Check path exists
test -d "<project-root>" || { echo "ERROR: Directory not found: <project-root>"; exit 1; }

# Quick Vue3 project check (package.json exists and references vue)
ls "<project-root>/package.json" >/dev/null 2>&1 && grep -q '"vue"' "<project-root>/package.json" || { echo "WARNING: No Vue3 project detected at <project-root>"; }
```

If the path is not a valid Vue3 project, warn the user and ask for confirmation before proceeding.

### Step 2: Locate the CoreSmith CLI

The CLI is at `skills/scripts/cli.mjs` within the CoreSmith package. Resolve its path relative to the skill's installation location.

```bash
# Typical locations to check:
# 1. Direct skill package path
# 2. node_modules/.superpowers/ path
# 3. Ask user if not found

CORESMITH_CLI=""
for candidate in \
  "skills/scripts/cli.mjs" \
  "../scripts/cli.mjs" \
  "node_modules/@coresmith/skills/scripts/cli.mjs"; do
  if [ -f "$candidate" ]; then
    CORESMITH_CLI="$candidate"
    break
  fi
done

if [ -z "$CORESMITH_CLI" ]; then
  echo "ERROR: Cannot locate CoreSmith CLI (skills/scripts/cli.mjs)."
  echo "Please provide the path to the CoreSmith package."
fi
```

### Step 3: Run the analyze command

```bash
cd "<project-root>" && node "<CORESMITH_CLI>" analyze
```

The CLI will:
- Scan the directory structure
- Detect the UI framework (Element Plus, Ant Design Vue, Vuetify, Naive UI, etc.)
- Identify the router type (vue-router, file-based routing, none)
- Detect the package manager (pnpm, npm, yarn)
- Detect path alias patterns (e.g., `@/` → `src/`)
- Write results to state.json

**Read the output summary only.** Look for the `SCAN_COMPLETE` marker in the script output. Never read the source files the script analyzed.

### Step 4: Read and display the analysis summary

After the CLI completes, read the state.json file that was written:

```bash
cat /tmp/coresmith/state.json 2>/dev/null || cat "<project-root>/.coresmith/state.json"
```

Display the results to the user:

```
## Scan Complete

- **Project root:** <project-root>
- **UI framework:** <detected-framework> (v<version>)
- **Router type:** <detected-router>
- **Package manager:** <detected-pm>
- **Alias pattern:** @/ → src/
- **Detected directories:**
  - src/components ✓
  - src/utils ✓
  - src/api ✓
  - src/assets ✓
  - public ✓

Analysis saved to state.json. Run cs-confirm to review and confirm the configuration.
```

The checkmarks (✓) indicate directories that are candidates for extraction into the core package.

### Step 5: Prompt next step

After displaying the summary, prompt the user:

```
Analysis complete. Run cs-confirm to review and confirm the configuration.
```

Then invoke `cs-confirm` to continue the pipeline.

## Error Recovery

| Error | Recovery Action |
|-------|----------------|
| Directory not found | Report: "Directory not found: `<path>`. Please check the path and try again." |
| No Vue3 project detected | Report: "No Vue3 project detected at `<path>` (no vue dependency in package.json). Continue anyway?" |
| CLI not found | Report: "Cannot locate CoreSmith CLI. Please provide the path to the CoreSmith package directory." |
| CLI execution error | Report the error message from the CLI output. Common causes: missing node_modules, permission issues. |
| State file not written | Report: "Scan completed but state file was not created. Check CLI output for errors." |

## Context Safety

- **Never read business source code.** The Agent only runs the CLI and reads its output summary.
- **Never `cat` or `Read` application source files.** Use `ls` for quick directory existence checks only.
- **The CLI output summary is the only data that enters Agent context.** All file analysis happens inside the Node.js scripts.
