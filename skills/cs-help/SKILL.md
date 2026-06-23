---
name: cs-help
description: Help documentation for CoreSmith — displays available commands, usage examples, and FAQ.
---

# cs-help — Help and Usage

Display usage instructions for the CoreSmith skill suite. This skill is informational only — it does not modify state or produce output files.

## Supported Commands

| Command | Description |
|---------|-------------|
| `/cs:scan` | Phase 1: Scan a Vue3 project and detect its structure |
| `/cs:confirm` | Phase 2: Review and confirm analysis results |
| `/cs:extract` | Phase 3: Extract core package into a monorepo |
| `/cs:create` | Phase 4: Scaffold a custom app linked to the core package |
| `/cs:help` | Display this help information |

## Sub-skills (invoked automatically)

The extraction runs as a 4-phase pipeline of specialized sub-skills:

| Sub-skill | Invocation | Purpose |
|-----------|-----------|---------|
| `cs-scan` | Automatic (Phase 1) | Scan project structure and detect configuration |
| `cs-confirm` | Automatic (Phase 2) | Display results and collect user confirmation |
| `cs-extract` | Automatic (Phase 3) | Extract core package and generate monorepo structure |
| `cs-create` | Automatic (Phase 4) | Scaffold custom app linked to core package |

The meta-skill `using-coresmith` orchestrates these automatically. You do not need to invoke sub-skills manually.

## Usage Examples

### Full pipeline (recommended)

```
User: "Extract the core package from my Vue3 project at ./my-app"

Agent:
  1. cs-scan → analyzes project structure, writes state.json
  2. cs-confirm → displays analysis table, asks for confirmation
     → User confirms: package name "@company/core", all extractable dirs
  3. cs-extract → creates packages/core/ with extracted code
  4. cs-create → scaffolds apps/vip-client/ linked to @company/core
```

### Individual commands

```
User: "Scan my project at ./my-app"
Agent: Invokes cs-scan only. Displays analysis results.

User: "Confirm the configuration"
Agent: Invokes cs-confirm only. Collects and saves user preferences.

User: "Extract the core package"
Agent: Invokes cs-extract only. Creates packages/core/.

User: "Create a new app called admin-panel"
Agent: Invokes cs-create only. Scaffolds apps/admin-panel/.
```

### Creating multiple custom apps

```
User: "Create apps for vip-client and customer-a"

Agent:
  1. Invokes cs-create --name vip-client → scaffolds apps/vip-client/
  2. Invokes cs-create --name customer-a → scaffolds apps/customer-a/

Both apps link to the same @company/core package.
```

### Resume partial pipeline

```
User: "Continue the extraction"

Agent (if state.json has analysis but no confirmation):
  → Starts from cs-confirm

Agent (if state.json has confirmation but no extraction):
  → Starts from cs-extract
```

## Pipeline Phases

| Phase | Input | Output | Script Calls |
|-------|-------|--------|:------------:|
| cs-scan | Project root path | state.json with analysis | Yes (`analyze`) |
| cs-confirm | state.json (analysis) | state.json (confirmed settings) | No (interactive) |
| cs-extract | state.json (confirmed) | packages/core/ + monorepo config | Yes (`extract`) |
| cs-create | state.json + app name | apps/<name>/ | Yes (`create`) |

## State File

All phases share state via a JSON file located at:

- `/tmp/coresmith/state.json` (Linux/macOS/Git Bash)
- `%TEMP%\coresmith\state.json` (Windows cmd/PowerShell)
- `<project-root>/.coresmith/state.json` (fallback)

## FAQ

### What Vue3 versions are supported?

CoreSmith supports Vue 3.x projects (3.0+). It detects the Vue version from your `package.json` and adjusts generated configuration accordingly. Both Composition API and Options API projects are supported.

### Can I use npm/yarn instead of pnpm?

CoreSmith is optimized for pnpm workspaces, which provide the best monorepo experience. npm and yarn workspaces are partially supported but may require manual adjustment of workspace configuration. pnpm is recommended.

### How do I update the core package?

When you make changes to the shared code in your original project, re-run the extraction:

1. Make changes in your original source files
2. Run `cs-extract` again — it will re-extract and update `packages/core/`
3. All custom apps automatically pick up the changes via the workspace link

### How do custom apps get core package updates?

Custom apps reference `@company/core` as a workspace dependency. When the core package is updated (via re-extraction), pnpm automatically resolves the latest local version. No publishing or version bumping needed during development.

For production, you would publish the core package to a registry and update the dependency version in each app's `package.json`.

### What if my project has a non-standard structure?

CoreSmith's `cs-scan` phase detects common Vue3 project structures automatically. If your project uses a non-standard layout:

1. `cs-scan` will still attempt detection and report what it finds
2. During `cs-confirm`, you can manually specify which directories to extract
3. The extraction will work with any directory structure — it copies what you confirm

If detection fails entirely, you can manually set the configuration in state.json and proceed from `cs-extract`.

## Troubleshooting

| Issue | Solution |
|-------|----------|
| "No Vue3 project detected" | Ensure `package.json` exists at the project root and lists `vue` as a dependency |
| "Cannot locate CoreSmith CLI" | Provide the full path to the CoreSmith package, or install it in your project |
| Extraction creates empty directories | Check that the confirmed directories exist and are not empty in the original project |
| pnpm install fails after cs-create | Run `pnpm install` manually from the project root; check for network issues or pnpm version |
| Import paths not rewritten correctly | Re-run `cs-extract`; check that the alias pattern was detected correctly during `cs-scan` |
| App won't start after cs-create | Run `pnpm install` from the project root, then `cd apps/<name> && pnpm dev` |
| State file is stale or corrupted | Delete the state file and re-run from `cs-scan` |

## Dependencies

- `node` >= 18 (required for CLI scripts)
- `pnpm` (recommended; npm/yarn partially supported)
