import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { writeState } from './state.mjs';

// ── Constants ────────────────────────────────────────────────────────────────

const EXTRACTABLE_DIRS = new Set([
  'api',
  'types',
  'composables',
  'hooks',
  'utils',
  'constants',
  'interfaces',
  'services',
  'stores',
  'store',
]);

const UI_FRAMEWORKS = [
  'element-plus',
  'ant-design-vue',
  'naive-ui',
  'vant',
  'arco-design',
];

const CORE_DEPS = ['vue', 'vue-router', 'pinia'];

// ── R1: Scan src/ subdirectories ─────────────────────────────────────────────

/**
 * Scan src/ for first-level subdirectories. Classify each as extractable or business.
 *
 * @param {string} projectRoot
 * @returns {{ detectedDirs: string[], allSrcDirs: string[] }}
 */
export function scanSrcDirs(projectRoot) {
  const srcPath = join(projectRoot, 'src');

  if (!existsSync(srcPath)) {
    return { detectedDirs: [], allSrcDirs: [] };
  }

  let entries;
  try {
    entries = readdirSync(srcPath, { withFileTypes: true });
  } catch {
    return { detectedDirs: [], allSrcDirs: [] };
  }

  const allSrcDirs = [];
  const detectedDirs = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    allSrcDirs.push(entry.name);

    if (EXTRACTABLE_DIRS.has(entry.name)) {
      detectedDirs.push(entry.name);
    }
  }

  return { detectedDirs: detectedDirs.sort(), allSrcDirs: allSrcDirs.sort() };
}

// ── R2: Detect UI framework ─────────────────────────────────────────────────

/**
 * Read project package.json and check dependencies/devDependencies for known UI frameworks.
 *
 * @param {string} projectRoot
 * @returns {{ name: string, version: string } | null}
 */
export function detectUiFramework(projectRoot) {
  const pkg = readPackageJson(projectRoot);
  if (!pkg) return null;

  const allDeps = {
    ...(pkg.dependencies || {}),
    ...(pkg.devDependencies || {}),
  };

  for (const framework of UI_FRAMEWORKS) {
    if (framework in allDeps) {
      return { name: framework, version: allDeps[framework] };
    }
  }

  return null;
}

// ── R3: Detect import alias pattern ─────────────────────────────────────────

/**
 * Detect the import alias pattern from tsconfig.json or vite.config.ts.
 *
 * @param {string} projectRoot
 * @returns {string} The alias pattern, e.g. "@/" or "~/"
 */
export function detectAliasPattern(projectRoot) {
  // Try tsconfig.json first
  const tsconfigAlias = readTsconfigAlias(projectRoot);
  if (tsconfigAlias) return tsconfigAlias;

  // Try vite.config.ts
  const viteAlias = readViteAlias(projectRoot);
  if (viteAlias) return viteAlias;

  console.warn('[analyzer] No alias pattern found in tsconfig.json or vite.config.ts, defaulting to "@/"');
  return '@/';
}

/**
 * Read alias from tsconfig.json compilerOptions.paths.
 * @param {string} projectRoot
 * @returns {string | null}
 */
function readTsconfigAlias(projectRoot) {
  const tsconfigPath = join(projectRoot, 'tsconfig.json');
  if (!existsSync(tsconfigPath)) return null;

  try {
    const raw = readFileSync(tsconfigPath, 'utf-8');
    // Strip trailing commas (common in tsconfig) for safe JSON.parse via a simple regex
    const cleaned = raw.replace(/,\s*([\]}])/g, '$1');
    const tsconfig = JSON.parse(cleaned);
    const paths = tsconfig?.compilerOptions?.paths;
    if (!paths || typeof paths !== 'object') return null;

    // Find the first path key that looks like an alias pattern (e.g. "@/*", "~/*")
    for (const key of Object.keys(paths)) {
      // Normalize: "@/*" -> "@/", "~/*" -> "~/"
      if (key.endsWith('/*')) return key.slice(0, -1);
      // Exact match patterns like "@"
      return key;
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Read alias from vite.config.ts via regex matching.
 * @param {string} projectRoot
 * @returns {string | null}
 */
function readViteAlias(projectRoot) {
  const candidates = ['vite.config.ts', 'vite.config.js', 'vite.config.mts', 'vite.config.mjs'];

  for (const filename of candidates) {
    const configPath = join(projectRoot, filename);
    if (!existsSync(configPath)) continue;

    try {
      const content = readFileSync(configPath, 'utf-8');

      // Look for patterns like: alias: { '@': path.resolve(...) } or alias: [{ find: '@', ... }]
      // Object shorthand: { '@': ... } or { '@/' : ... }
      const objectMatch = content.match(/['"](@\/?|~\/?)['"]\s*:/);
      if (objectMatch) {
        const val = objectMatch[1];
        return val.endsWith('/') ? val : val + '/';
      }

      // Array shorthand: { find: '@' } or { find: '@/' }
      const arrayMatch = content.match(/find:\s*['"](@\/?|~\/?)['"]/);
      if (arrayMatch) {
        const val = arrayMatch[1];
        return val.endsWith('/') ? val : val + '/';
      }
    } catch {
      // Read error, try next file
    }
  }

  return null;
}

// ── R4: Detect router type ──────────────────────────────────────────────────

/**
 * Detect router type by grep-searching router/ directory for keywords.
 * Uses keyword scanning only (no source code reading for context safety).
 *
 * @param {string} projectRoot
 * @returns {"static" | "dynamic" | "mixed"}
 */
export function detectRouterType(projectRoot) {
  const routerDir = join(projectRoot, 'src', 'router');
  if (!existsSync(routerDir)) return 'static';

  const files = listFiles(routerDir);
  if (files.length === 0) return 'static';

  let hasAddRoute = false;
  let hasBeforeEach = false;
  let hasBeforeResolve = false;

  for (const filePath of files) {
    try {
      const content = readFileSync(filePath, 'utf-8');
      if (content.includes('addRoute')) hasAddRoute = true;
      if (content.includes('beforeEach')) hasBeforeEach = true;
      if (content.includes('beforeResolve')) hasBeforeResolve = true;
    } catch {
      // Skip unreadable files
    }
  }

  if (hasAddRoute && (hasBeforeEach || hasBeforeResolve)) return 'mixed';
  if (hasAddRoute) return 'dynamic';
  return 'static';
}

// ── R5: Detect package manager and dependencies ─────────────────────────────

/**
 * Detect the package manager from lock files and read core dependency versions.
 *
 * @param {string} projectRoot
 * @returns {{ packageManager: string, dependencies: Record<string, string> }}
 */
export function detectPackageManager(projectRoot) {
  const packageManager = detectLockFile(projectRoot);

  const pkg = readPackageJson(projectRoot);
  const dependencies = {};

  if (pkg) {
    const allDeps = {
      ...(pkg.dependencies || {}),
      ...(pkg.devDependencies || {}),
    };

    for (const dep of CORE_DEPS) {
      if (dep in allDeps) {
        dependencies[dep] = allDeps[dep];
      }
    }
  }

  return { packageManager, dependencies };
}

/**
 * Detect package manager from lock file presence.
 * @param {string} projectRoot
 * @returns {string}
 */
function detectLockFile(projectRoot) {
  if (existsSync(join(projectRoot, 'pnpm-lock.yaml'))) return 'pnpm';
  if (existsSync(join(projectRoot, 'package-lock.json'))) return 'npm';
  if (existsSync(join(projectRoot, 'yarn.lock'))) return 'yarn';
  return 'unknown';
}

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Read and parse the project's package.json.
 * @param {string} projectRoot
 * @returns {object | null}
 */
function readPackageJson(projectRoot) {
  const pkgPath = join(projectRoot, 'package.json');
  if (!existsSync(pkgPath)) return null;

  try {
    const raw = readFileSync(pkgPath, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Recursively list all file paths under a directory.
 * @param {string} dir
 * @returns {string[]}
 */
function listFiles(dir) {
  const results = [];

  try {
    const entries = readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory()) {
        results.push(...listFiles(fullPath));
      } else if (entry.isFile()) {
        results.push(fullPath);
      }
    }
  } catch {
    // Directory unreadable
  }

  return results;
}

// ── R6: Main analyze function ────────────────────────────────────────────────

/**
 * Run full project analysis. Scans the project and writes results to state.json.
 *
 * @param {string} projectRoot - Absolute path to the project root
 * @returns {Promise<object>} The full analysis state object
 */
export async function analyze(projectRoot) {
  projectRoot = resolve(projectRoot);

  console.log(`[analyzer] Scanning project at: ${projectRoot}`);

  // R1
  const { detectedDirs, allSrcDirs } = scanSrcDirs(projectRoot);
  console.log(`[analyzer] Source directories: ${allSrcDirs.length} found, ${detectedDirs.length} extractable`);

  // R2
  const uiFramework = detectUiFramework(projectRoot);
  console.log(`[analyzer] UI framework: ${uiFramework ? uiFramework.name : 'none detected'}`);

  // R3
  const aliasPattern = detectAliasPattern(projectRoot);
  console.log(`[analyzer] Import alias: ${aliasPattern}`);

  // R4
  const routerType = detectRouterType(projectRoot);
  console.log(`[analyzer] Router type: ${routerType}`);

  // R5
  const { packageManager, dependencies } = detectPackageManager(projectRoot);
  console.log(`[analyzer] Package manager: ${packageManager}`);

  // R6 — Assemble and write state
  const state = {
    projectRoot,
    detectedDirs,
    allSrcDirs,
    uiFramework,
    aliasPattern,
    routerType,
    packageManager,
    dependencies,
  };

  writeState(projectRoot, state);

  console.log('[analyzer] SCAN_COMPLETE');
  console.log(JSON.stringify(state, null, 2));

  return state;
}
