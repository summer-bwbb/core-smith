import {
  readdirSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  cpSync,
  statSync,
} from 'node:fs';
import { join, relative, dirname, extname } from 'node:path';
import { readState, getStatePath } from './state.mjs';

// ── Constants ────────────────────────────────────────────────────────────────

const REWRITABLE_EXTENSIONS = new Set(['.ts', '.js', '.vue', '.mts', '.mjs', '.tsx', '.jsx']);

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Match a balanced closing parenthesis starting from an opening '(' at startIndex.
 * @param {string} str
 * @param {number} startIndex - index of the opening '('
 * @returns {number} index of the matching ')', or -1 if not found
 */
function matchBalancedParens(str, startIndex) {
  let depth = 0;
  let i = startIndex;
  while (i < str.length) {
    if (str[i] === '(') depth++;
    else if (str[i] === ')') {
      depth--;
      if (depth === 0) return i;
    }
    i++;
  }
  return -1;
}

/**
 * Remove a createRouter(...) call from code content, handling nested parentheses.
 * @param {string} content
 * @returns {string}
 */
function removeCreateRouterCall(content) {
  const pattern = /\n?\s*(const\s+router\s*=\s*createRouter|export\s+default\s+createRouter)\s*\(/g;
  let match;
  while ((match = pattern.exec(content)) !== null) {
    const openParenIndex = content.indexOf('(', match.index + match[0].length - 1);
    if (openParenIndex === -1) continue;

    const closeParenIndex = matchBalancedParens(content, openParenIndex);
    if (closeParenIndex === -1) continue;

    // Find trailing semicolon and whitespace after the closing paren
    const restStart = closeParenIndex + 1;
    const restMatch = content.slice(restStart).match(/^\s*;?\s*/);
    const restEnd = restStart + (restMatch ? restMatch[0].length : 0);

    content = content.slice(0, match.index) + '\n' + content.slice(restEnd);
    // Reset regex since we modified the string
    pattern.lastIndex = 0;
  }
  return content;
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

/**
 * Escape a string for use in a regex.
 * @param {string} str
 * @returns {string}
 */
function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ── R1: Copy confirmed directories to packages/core ──────────────────────────

/**
 * Copy each dir in confirmedDirs from src/ to packages/core/src/.
 * Original src/ files are NOT modified or deleted.
 *
 * @param {string} projectRoot
 * @param {string[]} confirmedDirs
 * @returns {{ copiedDirs: string[], fileCounts: Record<string, number> }}
 */
export function copyDirectories(projectRoot, confirmedDirs) {
  const copiedDirs = [];
  const fileCounts = {};

  for (const dir of confirmedDirs) {
    const srcDir = join(projectRoot, 'src', dir);
    const destDir = join(projectRoot, 'packages', 'core', 'src', dir);

    if (!existsSync(srcDir)) {
      continue;
    }

    mkdirSync(destDir, { recursive: true });
    cpSync(srcDir, destDir, { recursive: true });

    const files = listFiles(destDir);
    copiedDirs.push(dir);
    fileCounts[dir] = files.length;
  }

  return { copiedDirs, fileCounts };
}

// ── R2: Rewrite import paths ─────────────────────────────────────────────────

/**
 * Build the regex pattern that matches alias imports referencing extracted directories.
 *
 * @param {string} aliasPattern  e.g. "@/" or "~/"
 * @param {string[]} confirmedDirs
 * @returns {RegExp}
 */
function buildImportRegex(aliasPattern, confirmedDirs) {
  // Build a pattern like: (@/|~/)(api|types|composables|router)([/)"'])
  const escaped = escapeRegex(aliasPattern);
  const dirs = confirmedDirs.map(escapeRegex).join('|');
  // Match the alias followed by one of the confirmed dirs, then a path separator or quote/end
  return new RegExp(`(['"])${escaped}(${dirs})(/[^'"]*)?\\1`, 'g');
}

/**
 * Rewrite alias imports in a single file's content.
 *
 * Handles these import forms:
 * - import X from '@/...'
 * - import { X } from '@/...'
 * - import type { X } from '@/...'
 * - const X = import('@/...')
 * - export { X } from '@/...'
 * - export * from '@/...'
 *
 * @param {string} content - file content
 * @param {string} aliasPattern - e.g. "@/" or "~/"
 * @param {string} packageName - e.g. "@my-lib/core"
 * @param {string[]} confirmedDirs
 * @returns {string} rewritten content
 */
export function rewriteImports(content, aliasPattern, packageName, confirmedDirs) {
  if (!confirmedDirs.length) return content;

  const escaped = escapeRegex(aliasPattern);
  const dirs = confirmedDirs.map(escapeRegex).join('|');

  // Match: (quote)(alias)(dir)(optional rest)(quote)
  // The regex needs to match inside from '...' or import('...')
  // Pattern: quote @/ dir optional-path quote
  const pattern = new RegExp(
    `(['"])${escaped}(${dirs})((?:/[^'"]*)?)\\1`,
    'g',
  );

  return content.replace(pattern, (_match, quote, dir, rest) => {
    return `${quote}${packageName}/${dir}${rest}${quote}`;
  });
}

/**
 * Rewrite imports in all .ts/.js/.vue files within the copied tree.
 *
 * @param {string} projectRoot
 * @param {string[]} confirmedDirs
 * @param {string} aliasPattern
 * @param {string} packageName
 * @returns {number} number of files rewritten
 */
export function rewriteAllImports(projectRoot, confirmedDirs, aliasPattern, packageName) {
  let rewrittenCount = 0;

  for (const dir of confirmedDirs) {
    const destDir = join(projectRoot, 'packages', 'core', 'src', dir);
    if (!existsSync(destDir)) continue;

    const files = listFiles(destDir);
    for (const filePath of files) {
      const ext = extname(filePath);
      if (!REWRITABLE_EXTENSIONS.has(ext)) continue;

      const content = readFileSync(filePath, 'utf-8');
      const newContent = rewriteImports(content, aliasPattern, packageName, confirmedDirs);

      if (newContent !== content) {
        writeFileSync(filePath, newContent, 'utf-8');
        rewrittenCount++;
      }
    }
  }

  return rewrittenCount;
}

// ── R3: Adjust router to baseRoutes export ───────────────────────────────────

/**
 * Transform router/index.ts: rename routes to baseRoutes (exported),
 * remove createRouter() call and export default.
 *
 * @param {string} content - original router/index.ts content
 * @returns {string} transformed content
 */
export function transformRouterContent(content) {
  let result = content;

  // Step 1: Find and rename route variable declarations to exported baseRoutes
  // Match patterns like: const routes = [...] or const routes: RouteRecordRaw[] = [...]
  result = result.replace(
    /\b(const|let|var)\s+(routes)\b/g,
    'export const baseRoutes',
  );

  // Step 2: Remove lines that create and export the router instance
  // Uses balanced-parentheses helper to correctly handle nested parens
  // (e.g. createWebHistory() inside createRouter({...}))

  // Remove: const router = createRouter({...}) and export default createRouter({...})
  result = removeCreateRouterCall(result);

  // Remove: export default router
  result = result.replace(
    /\n?\s*export\s+default\s+router\s*;?\s*/g,
    '\n',
  );

  // Clean up multiple blank lines
  result = result.replace(/\n{3,}/g, '\n\n');

  return result;
}

/**
 * Generate apps/base-app/src/router/index.ts content.
 *
 * @param {string} packageName
 * @param {string} routerType
 * @returns {string}
 */
export function generateBaseAppRouter(packageName, routerType) {
  let content = `import { createRouter, createWebHistory } from 'vue-router'
import { baseRoutes } from '${packageName}'

const router = createRouter({
  history: createWebHistory(),
  routes: baseRoutes,
})
`;

  if (routerType === 'dynamic' || routerType === 'mixed') {
    content += `
// NOTE: This project uses dynamic route registration.
// Use router.addRoute() to register additional routes at runtime.
// Example:
//   import { dynamicRoutes } from './dynamic-routes'
//   dynamicRoutes.forEach(route => router.addRoute(route))
`;
  }

  content += `
export default router
`;

  return content;
}

/**
 * Process router transformation: transform copied router and generate base-app router.
 *
 * @param {string} projectRoot
 * @param {string} packageName
 * @param {string} routerType
 * @returns {{ transformed: boolean, baseAppRouter: string | null }}
 */
export function processRouter(projectRoot, packageName, routerType) {
  const routerSrc = join(projectRoot, 'packages', 'core', 'src', 'router', 'index.ts');

  if (!existsSync(routerSrc)) {
    return { transformed: false, baseAppRouter: null };
  }

  // Transform the core router file
  const content = readFileSync(routerSrc, 'utf-8');
  const transformed = transformRouterContent(content);
  writeFileSync(routerSrc, transformed, 'utf-8');

  // Generate base-app router
  const baseAppRouter = generateBaseAppRouter(packageName, routerType);

  return { transformed: true, baseAppRouter };
}

// ── R4: Generate packages/core/package.json ──────────────────────────────────

/**
 * Generate packages/core/package.json content.
 *
 * @param {object} state
 * @returns {string} JSON string
 */
export function generateCorePackageJson(state) {
  const { packageName, dependencies = {}, uiFramework } = state;

  const peerDeps = {};

  if (dependencies.vue) peerDeps.vue = dependencies.vue;
  if (dependencies['vue-router']) peerDeps['vue-router'] = dependencies['vue-router'];
  if (dependencies.pinia) peerDeps.pinia = dependencies.pinia;
  if (uiFramework) peerDeps[uiFramework.name] = uiFramework.version;

  const pkg = {
    name: packageName,
    version: '0.1.0',
    type: 'module',
    main: './dist/index.cjs',
    module: './dist/index.js',
    types: './dist/index.d.ts',
    exports: {
      '.': {
        import: './dist/index.js',
        require: './dist/index.cjs',
        types: './dist/index.d.ts',
      },
    },
    peerDependencies: peerDeps,
    devDependencies: {
      vite: '^5.0.0',
      'vite-plugin-dts': '^3.0.0',
    },
  };

  return JSON.stringify(pkg, null, 2) + '\n';
}

// ── R5: Generate packages/core/vite.config.ts ────────────────────────────────

/**
 * Generate packages/core/vite.config.ts content.
 *
 * @param {object} state
 * @returns {string}
 */
export function generateCoreViteConfig(state) {
  const { dependencies = {}, uiFramework } = state;

  const externals = [];
  if (dependencies.vue) externals.push('vue');
  if (dependencies['vue-router']) externals.push('vue-router');
  if (dependencies.pinia) externals.push('pinia');
  if (uiFramework) externals.push(uiFramework.name);

  const externalEntries = externals.map((dep) => `        '${dep}',`).join('\n');

  return `import { defineConfig } from 'vite'
import dts from 'vite-plugin-dts'
import { resolve } from 'node:path'

export default defineConfig({
  plugins: [dts({ rollupTypes: true })],
  build: {
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      formats: ['es', 'cjs'],
      fileName: (format) => \`index.\${format === 'es' ? 'js' : 'cjs'}\`,
    },
    rollupOptions: {
      external: [
${externalEntries}
      ],
    },
  },
})
`;
}

// ── R6: Generate packages/core/src/index.ts ──────────────────────────────────

/**
 * Generate packages/core/src/index.ts — aggregate re-export of all extracted dirs.
 *
 * @param {string[]} confirmedDirs
 * @returns {string}
 */
export function generateCoreIndex(confirmedDirs) {
  const sorted = [...confirmedDirs].sort();
  const lines = sorted.map((dir) => `export * from './${dir}'`);
  return lines.join('\n') + '\n';
}

// ── R7: Generate/update pnpm-workspace.yaml ──────────────────────────────────

/**
 * Generate or update pnpm-workspace.yaml to include packages/* and apps/*.
 *
 * @param {string} projectRoot
 * @returns {'created' | 'updated' | 'unchanged'}
 */
export function generateWorkspaceYaml(projectRoot) {
  const yamlPath = join(projectRoot, 'pnpm-workspace.yaml');
  const requiredEntries = ['packages/*', 'apps/*'];

  if (existsSync(yamlPath)) {
    const content = readFileSync(yamlPath, 'utf-8');
    let needsUpdate = false;

    for (const entry of requiredEntries) {
      if (!content.includes(entry)) {
        needsUpdate = true;
        break;
      }
    }

    if (!needsUpdate) return 'unchanged';

    // Append missing entries
    let updated = content.trimEnd();
    for (const entry of requiredEntries) {
      if (!updated.includes(entry)) {
        // If there's already a packages: section, add the entry
        if (updated.includes('packages:')) {
          updated += `\n  - "${entry}"`;
        } else {
          updated += `\npackages:\n  - "${entry}"`;
        }
      }
    }
    writeFileSync(yamlPath, updated + '\n', 'utf-8');
    return 'updated';
  }

  // Create new file
  const content = `packages:
  - "packages/*"
  - "apps/*"
`;
  writeFileSync(yamlPath, content, 'utf-8');
  return 'created';
}

// ── R8: Generate apps/base-app/ structure ─────────────────────────────────────

/**
 * Generate apps/base-app/package.json.
 *
 * @param {object} state
 * @returns {string}
 */
export function generateBaseAppPackageJson(state) {
  const { packageName, dependencies = {}, uiFramework } = state;

  const deps = {};
  if (dependencies.vue) deps.vue = dependencies.vue;
  if (dependencies['vue-router']) deps['vue-router'] = dependencies['vue-router'];
  if (dependencies.pinia) deps.pinia = dependencies.pinia;
  if (uiFramework) deps[uiFramework.name] = uiFramework.version;
  deps[packageName] = 'workspace:*';

  const pkg = {
    name: 'base-app',
    version: '0.0.1',
    private: true,
    type: 'module',
    scripts: {
      dev: 'vite',
      build: 'vite build',
      preview: 'vite preview',
    },
    dependencies: deps,
    devDependencies: {
      vite: '^5.0.0',
      '@vitejs/plugin-vue': '^5.0.0',
    },
  };

  return JSON.stringify(pkg, null, 2) + '\n';
}

/**
 * Generate apps/base-app/vite.config.ts.
 *
 * @param {object} state
 * @returns {string}
 */
export function generateBaseAppViteConfig(state) {
  const { aliasPattern, uiFramework } = state;

  // The alias in the base-app should map the aliasPattern back to src/
  // This mirrors the original project's alias configuration
  return `import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '${aliasPattern}': resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 3000,
  },
})
`;
}

/**
 * Generate apps/base-app/src/main.ts.
 *
 * @param {object} state
 * @returns {string}
 */
export function generateBaseAppMain(state) {
  const { dependencies = {} } = state;
  const hasPinia = !!dependencies.pinia;

  let imports = `import { createApp } from 'vue'
import App from './App.vue'
import router from './router'`;

  if (hasPinia) {
    imports += `\nimport { createPinia } from 'pinia'`;
  }

  let setup = `
const app = createApp(App)
app.use(router)`;

  if (hasPinia) {
    setup += `\napp.use(createPinia())`;
  }

  setup += `\napp.mount('#app')
`;

  return imports + setup;
}

/**
 * Generate apps/base-app/src/App.vue.
 *
 * @returns {string}
 */
export function generateBaseAppAppVue() {
  return `<template>
  <router-view />
</template>
`;
}

/**
 * Generate apps/base-app/index.html.
 *
 * @returns {string}
 */
export function generateBaseAppIndexHtml() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Base App</title>
</head>
<body>
  <div id="app"></div>
  <script type="module" src="/src/main.ts"></script>
</body>
</html>
`;
}

/**
 * Write all apps/base-app/ files.
 *
 * @param {string} projectRoot
 * @param {object} state
 * @param {string | null} baseAppRouterContent
 * @returns {string[]} list of generated file paths (relative)
 */
export function generateBaseApp(projectRoot, state, baseAppRouterContent) {
  const baseAppDir = join(projectRoot, 'apps', 'base-app');
  const generatedFiles = [];

  // Ensure base-app directory exists
  mkdirSync(baseAppDir, { recursive: true });

  // apps/base-app/package.json
  const pkgPath = join(baseAppDir, 'package.json');
  writeFileSync(pkgPath, generateBaseAppPackageJson(state), 'utf-8');
  generatedFiles.push('apps/base-app/package.json');

  // apps/base-app/vite.config.ts
  const vitePath = join(baseAppDir, 'vite.config.ts');
  writeFileSync(vitePath, generateBaseAppViteConfig(state), 'utf-8');
  generatedFiles.push('apps/base-app/vite.config.ts');

  // apps/base-app/src/main.ts
  const mainPath = join(baseAppDir, 'src', 'main.ts');
  mkdirSync(dirname(mainPath), { recursive: true });
  writeFileSync(mainPath, generateBaseAppMain(state), 'utf-8');
  generatedFiles.push('apps/base-app/src/main.ts');

  // apps/base-app/src/App.vue
  const appVuePath = join(baseAppDir, 'src', 'App.vue');
  writeFileSync(appVuePath, generateBaseAppAppVue(), 'utf-8');
  generatedFiles.push('apps/base-app/src/App.vue');

  // apps/base-app/src/router/index.ts (from R3)
  if (baseAppRouterContent) {
    const routerPath = join(baseAppDir, 'src', 'router', 'index.ts');
    mkdirSync(dirname(routerPath), { recursive: true });
    writeFileSync(routerPath, baseAppRouterContent, 'utf-8');
    generatedFiles.push('apps/base-app/src/router/index.ts');
  }

  // apps/base-app/index.html
  const htmlPath = join(baseAppDir, 'index.html');
  writeFileSync(htmlPath, generateBaseAppIndexHtml(), 'utf-8');
  generatedFiles.push('apps/base-app/index.html');

  return generatedFiles;
}

// ── R9: Output extraction summary ────────────────────────────────────────────

/**
 * Build and print extraction summary.
 *
 * @param {string[]} copiedDirs
 * @param {Record<string, number>} fileCounts
 * @param {string[]} generatedFiles
 */
function printSummary(copiedDirs, fileCounts, generatedFiles) {
  console.log('EXTRACT_COMPLETE');
  console.log(`Extracted directories: ${copiedDirs.join(', ')}`);
  console.log('Generated files:');

  // Core package generated files
  const coreGenerated = [
    'packages/core/package.json',
    'packages/core/vite.config.ts',
    'packages/core/src/index.ts',
  ];

  for (const file of coreGenerated) {
    console.log(`  ${file}`);
  }

  // Copied directory file counts
  for (const dir of copiedDirs) {
    const count = fileCounts[dir] || 0;
    console.log(`  packages/core/src/${dir}/ (${count} files)`);
  }

  // Base app generated files
  for (const file of generatedFiles) {
    console.log(`  ${file}`);
  }

  // pnpm-workspace.yaml
  console.log('  pnpm-workspace.yaml');
}

// ── Main extract function ────────────────────────────────────────────────────

/**
 * Main extraction function. Reads state and performs the full extraction.
 *
 * @param {string} statePath - path to state.json
 * @param {{ confirm?: boolean }} options
 */
export async function extract(statePath, options = {}) {
  // Read state from the state file path
  let state;
  try {
    const raw = readFileSync(statePath, 'utf-8');
    state = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Failed to read state file at ${statePath}: ${err.message}`);
  }

  const projectRoot = state.projectRoot;
  if (!projectRoot) {
    throw new Error('state.json missing projectRoot');
  }

  const confirmedDirs = state.confirmedDirs || state.detectedDirs || [];
  const packageName = state.packageName || state.name || '@coresmith/core';
  const aliasPattern = state.aliasPattern || '@/';
  const routerType = state.routerType || 'static';

  // Ensure packageName is set in state for generator functions
  state.packageName = packageName;

  if (confirmedDirs.length === 0) {
    console.log('EXTRACT_COMPLETE');
    console.log('No directories to extract.');
    return;
  }

  // ── R1: Copy directories ────────────────────────────────────────────────
  const { copiedDirs, fileCounts } = copyDirectories(projectRoot, confirmedDirs);
  console.log(`[extractor] Copied ${copiedDirs.length} directories to packages/core/src/`);

  // ── R2: Rewrite imports ─────────────────────────────────────────────────
  const rewrittenCount = rewriteAllImports(projectRoot, copiedDirs, aliasPattern, packageName);
  console.log(`[extractor] Rewrote imports in ${rewrittenCount} files`);

  // ── R3: Process router ──────────────────────────────────────────────────
  const routerInConfirmed = copiedDirs.includes('router');
  let baseAppRouterContent = null;

  if (routerInConfirmed) {
    const { baseAppRouter } = processRouter(projectRoot, packageName, routerType);
    baseAppRouterContent = baseAppRouter;
    console.log('[extractor] Transformed router to baseRoutes pattern');
  } else {
    // Generate a simple base-app router even without extracted router
    baseAppRouterContent = generateBaseAppRouter(packageName, routerType);
  }

  // ── R4: Generate packages/core/package.json ─────────────────────────────
  const corePkgPath = join(projectRoot, 'packages', 'core', 'package.json');
  writeFileSync(corePkgPath, generateCorePackageJson(state), 'utf-8');

  // ── R5: Generate packages/core/vite.config.ts ───────────────────────────
  const coreVitePath = join(projectRoot, 'packages', 'core', 'vite.config.ts');
  writeFileSync(coreVitePath, generateCoreViteConfig(state), 'utf-8');

  // ── R6: Generate packages/core/src/index.ts ─────────────────────────────
  const coreIndexPath = join(projectRoot, 'packages', 'core', 'src', 'index.ts');
  writeFileSync(coreIndexPath, generateCoreIndex(copiedDirs), 'utf-8');

  // ── R7: Generate pnpm-workspace.yaml ────────────────────────────────────
  generateWorkspaceYaml(projectRoot);

  // ── R8: Generate apps/base-app/ ─────────────────────────────────────────
  const generatedFiles = generateBaseApp(projectRoot, state, baseAppRouterContent);

  // ── R9: Print summary ──────────────────────────────────────────────────
  printSummary(copiedDirs, fileCounts, generatedFiles);
}
