---
name: cs-confirm
description: Phase 2 of CoreSmith — display analysis results as a table, collect user confirmation on package name, extraction directories, and router type. Updates state.json with confirmed settings.
---

# cs-confirm — Phase 2: Configuration Confirmation

Display the analysis results from `cs-scan` and interactively collect user confirmation on package name, extraction directories, and router type. This is the second phase of the CoreSmith pipeline. This phase involves **no script calls** — it is pure Agent interaction with the user, reading from and writing to the shared state file.

## Purpose

Interactive confirmation of scan results. The Agent reads the analysis from state.json, presents it to the user in a clear format, collects any modifications, and writes the confirmed settings back to state.json.

## State File

Location (platform-appropriate):
- **Linux/macOS:** `/tmp/coresmith/state.json`
- **Windows:** `/tmp/coresmith/state.json` (Git Bash) or `%TEMP%\coresmith\state.json`
- **Fallback:** `<project-root>/.coresmith/state.json`

### Read Existing State

Read the state file to obtain the analysis results from `cs-scan`:

```bash
STATE_FILE=""
if [ -f /tmp/coresmith/state.json ]; then
  STATE_FILE="/tmp/coresmith/state.json"
elif [ -f .coresmith/state.json ]; then
  STATE_FILE=".coresmith/state.json"
fi

if [ -z "$STATE_FILE" ]; then
  echo "ERROR: No state file found."
fi
```

If the state file is missing or does not contain analysis data:
- Prompt: "No analysis results found. Please run cs-scan first to analyze your project."
- Do not proceed.

If the state file already has `confirmedDirs` and `confirmedAt` populated:
- Report: "Configuration was previously confirmed. Would you like to re-confirm or proceed to extraction?"

---

## Process

### Step 1: Display analysis results as a formatted table

Read the state.json and present the detected configuration:

```
## Project Analysis Results

| Property | Detected Value |
|----------|---------------|
| Project root | <projectRoot> |
| UI framework | <uiFramework> (v<version>) |
| Router type | <routerType> |
| Package manager | <packageManager> |
| Alias pattern | @/ → src/ |

### Detected Directories

| Directory | Extractable | Notes |
|-----------|:-----------:|-------|
| src/components | ✓ | Shared UI components |
| src/utils | ✓ | Utility functions |
| src/api | ✓ | API client layer |
| src/assets | ✓ | Static assets |
| src/views | | App-specific pages (not extractable) |
| src/router | | Router config (not extractable) |
| public | ✓ | Public static files |
```

Use the analysis data from state.json to populate the table. Mark extractable directories with ✓ and non-extractable ones with blank or "—" based on the analysis results.

### Step 2: Collect user confirmation

Present three questions and wait for user responses:

#### a. Package name

```
**Package name** (default: `@company/core`):
Enter a package name or press Enter to accept the default.
```

Common conventions:
- `@<org>/core` — scoped npm package
- `core` — simple unscoped name
- `@company/core-ui` — if UI-focused

#### b. Extraction directories

```
**Extraction directories** (default: all extractable dirs shown above):
Enter directory names separated by commas, or press Enter to accept all.
```

The user can:
- Accept all detected extractable directories (default)
- Specify a subset: `components, utils`
- Add custom directories not in the detected list

#### c. Router type (if uncertain)

If the scan detected the router type with high confidence, show it and ask for confirmation:

```
**Router type:** vue-router (detected with high confidence)
Accept? (Y/n):
```

If the scan was uncertain, present options:

```
**Router type** — multiple patterns detected. Please select:
  A) vue-router (standard Vue Router with explicit route definitions)
  B) file-based routing (vite-plugin-pages or similar)
  C) none (no client-side routing)
```

### Step 3: Update state.json with confirmed settings

After collecting user input, write the confirmed settings back to state.json:

```bash
# Read current state and merge in confirmed settings
# Use the Write tool or a heredoc to update state.json
```

Add these fields to the existing state:

```json
{
  "packageName": "@company/core",
  "confirmedDirs": ["src/components", "src/utils", "src/api", "src/assets", "public"],
  "routerType": "vue-router",
  "confirmedAt": "2026-06-23T10:05:00Z"
}
```

To generate the timestamp:
```bash
date -u +"%Y-%m-%dT%H:%M:%SZ" 2>/dev/null || python3 -c "from datetime import datetime,timezone; print(datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'))" 2>/dev/null || echo "unknown-timestamp"
```

### Step 4: Display confirmation summary

```
## Configuration Confirmed

| Setting | Value |
|---------|-------|
| Package name | @company/core |
| Extraction directories | src/components, src/utils, src/api, src/assets, public |
| Router type | vue-router |
| Package manager | pnpm |

Configuration saved to state.json. Run cs-extract to extract the core package.
```

### Step 5: Prompt next step

```
Configuration confirmed. Run cs-extract to extract the core package.
```

Then invoke `cs-extract` to continue the pipeline.

---

## Error Recovery

| Error | Recovery Action |
|-------|----------------|
| State file missing | Prompt: "No analysis results found. Please run cs-scan first." |
| Incomplete analysis data | Report which fields are missing. Prompt: "Analysis is incomplete. Please re-run cs-scan." |
| User cancels confirmation | Report: "Confirmation cancelled. Your analysis is saved — you can resume with cs-confirm at any time." |
| Invalid package name format | Warn: "Package name `<name>` does not follow npm naming conventions. Continue anyway?" |

## Context Safety

- **No script calls in this phase.** This is pure Agent-to-user interaction.
- **Only state.json is read and written.** No business source code is accessed.
- **Summary data stays under 1KB.** Display only the high-level configuration, never raw project contents.
