import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { execSync } from 'node:child_process';
import { readState, updateState } from './state.mjs';

// ── R2: Generate package.json ────────────────────────────────────────────────

/**
 * Generate apps/<name>/package.json content.
 *
 * @param {string} appName - The app name (directory and package name)
 * @param {object} state - The state.json object
 * @returns {string} JSON string
 */
export function generateAppPackageJson(appName, state) {
  const { packageName, dependencies = {}, uiFramework } = state;

  const deps = {};
  deps[packageName] = 'workspace:*';
  if (dependencies.vue) deps.vue = dependencies.vue;
  else deps.vue = '^3.4.0';
  if (dependencies['vue-router']) deps['vue-router'] = dependencies['vue-router'];
  else deps['vue-router'] = '^4.3.0';
  if (uiFramework) deps[uiFramework.name] = uiFramework.version;
  if (dependencies.pinia) deps.pinia = dependencies.pinia;

  const pkg = {
    name: appName,
    version: '0.0.1',
    private: true,
    type: 'module',
    scripts: {
      dev: 'vite',
      build: 'vue-tsc --noEmit && vite build',
      preview: 'vite preview',
    },
    dependencies: deps,
    devDependencies: {
      '@vitejs/plugin-vue': '^5.0.0',
      vite: '^5.0.0',
      typescript: '~5.3.0',
      'vue-tsc': '^2.0.0',
    },
  };

  return JSON.stringify(pkg, null, 2) + '\n';
}

// ── R3: Generate vite.config.ts ──────────────────────────────────────────────

/**
 * Generate apps/<name>/vite.config.ts content.
 *
 * @param {string} aliasPattern - Alias pattern from state (e.g. "@/" or "~/")
 * @returns {string}
 */
export function generateAppViteConfig(aliasPattern) {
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
})
`;
}

// ── R4: Generate router ──────────────────────────────────────────────────────

/**
 * Generate apps/<name>/src/router/index.ts content.
 *
 * @param {string} packageName - The core package name
 * @param {string} routerType - Router type: 'static', 'dynamic', or 'mixed'
 * @returns {string}
 */
export function generateAppRouter(packageName, routerType) {
  let content = `import { createRouter, createWebHistory } from 'vue-router'
import { baseRoutes } from '${packageName}'

const extraRoutes = [
  // Add your custom routes here
  // { path: '/custom', component: () => import('../views/Custom.vue') },
]

const router = createRouter({
  history: createWebHistory(),
  routes: [...baseRoutes, ...extraRoutes],
})

export default router
`;

  if (routerType === 'dynamic' || routerType === 'mixed') {
    content = `// For dynamic permission routing, use router.addRoute() after login
// Example:
//   router.addRoute({
//     path: '/admin',
//     component: () => import('../views/Admin.vue'),
//     meta: { requiresAuth: true },
//   })

` + content;
  }

  return content;
}

// ── R5: Generate main.ts ─────────────────────────────────────────────────────

/**
 * Generate apps/<name>/src/main.ts content.
 *
 * @param {boolean} hasPinia - Whether pinia is in dependencies
 * @returns {string}
 */
export function generateAppMain(hasPinia) {
  let imports = `import { createApp } from 'vue'
import App from './App.vue'
import router from './router'`;

  if (hasPinia) {
    imports += `\nimport { createPinia } from 'pinia'`;
  }

  let setup = `
const app = createApp(App)
`;

  if (hasPinia) {
    setup += `app.use(createPinia())
`;
  }

  setup += `app.use(router)
app.mount('#app')
`;

  return imports + setup;
}

// ── R6: Generate App.vue ─────────────────────────────────────────────────────

/**
 * Generate apps/<name>/src/App.vue content.
 *
 * @returns {string}
 */
export function generateAppVue() {
  return `<template>
  <router-view />
</template>
`;
}

// ── R1: Create directory structure + R2-R7: Write all files ──────────────────

/**
 * Create the full custom app scaffolding under apps/<name>/.
 *
 * @param {string} projectRoot - Absolute path to the project root
 * @param {string} appName - The app name
 * @param {object} state - The state.json object
 * @returns {string[]} List of generated file paths (relative to projectRoot)
 */
export function scaffoldApp(projectRoot, appName, state) {
  const appDir = join(projectRoot, 'apps', appName);
  const generatedFiles = [];

  const hasPinia = !!(state.dependencies && state.dependencies.pinia);
  const aliasPattern = state.aliasPattern || '@/';
  const packageName = state.packageName || '@coresmith/core';
  const routerType = state.routerType || 'static';

  // R1: Create directory structure
  const dirs = ['src', 'src/views', 'src/router', 'src/styles'];
  for (const dir of dirs) {
    mkdirSync(join(appDir, dir), { recursive: true });
  }

  // R2: package.json
  const pkgPath = join(appDir, 'package.json');
  writeFileSync(pkgPath, generateAppPackageJson(appName, state), 'utf-8');
  generatedFiles.push(`apps/${appName}/package.json`);

  // R3: vite.config.ts
  const vitePath = join(appDir, 'vite.config.ts');
  writeFileSync(vitePath, generateAppViteConfig(aliasPattern), 'utf-8');
  generatedFiles.push(`apps/${appName}/vite.config.ts`);

  // R4: router
  const routerPath = join(appDir, 'src', 'router', 'index.ts');
  writeFileSync(routerPath, generateAppRouter(packageName, routerType), 'utf-8');
  generatedFiles.push(`apps/${appName}/src/router/index.ts`);

  // R5: main.ts
  const mainPath = join(appDir, 'src', 'main.ts');
  writeFileSync(mainPath, generateAppMain(hasPinia), 'utf-8');
  generatedFiles.push(`apps/${appName}/src/main.ts`);

  // R6: App.vue
  const appVuePath = join(appDir, 'src', 'App.vue');
  writeFileSync(appVuePath, generateAppVue(), 'utf-8');
  generatedFiles.push(`apps/${appName}/src/App.vue`);

  // R7: index.html
  const indexHtmlPath = join(appDir, 'index.html');
  writeFileSync(indexHtmlPath, generateIndexHtml(appName), 'utf-8');
  generatedFiles.push(`apps/${appName}/index.html`);

  // R7: .gitkeep in views/
  const gitkeepPath = join(appDir, 'src', 'views', '.gitkeep');
  writeFileSync(gitkeepPath, '', 'utf-8');
  generatedFiles.push(`apps/${appName}/src/views/.gitkeep`);

  return generatedFiles;
}

/**
 * Generate apps/<name>/index.html content.
 *
 * @param {string} appName - The app name for the title
 * @returns {string}
 */
export function generateIndexHtml(appName) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${appName}</title>
</head>
<body>
  <div id="app"></div>
  <script type="module" src="/src/main.ts"></script>
</body>
</html>
`;
}

// ── R8: Run pnpm install ─────────────────────────────────────────────────────

/**
 * Run pnpm install in the app directory. Best-effort — warns on failure.
 *
 * @param {string} appDir - Absolute path to the app directory
 */
export function runPnpmInstall(appDir) {
  try {
    execSync('pnpm install', { cwd: appDir, stdio: 'pipe' });
    console.log(`[creator] pnpm install succeeded in ${appDir}`);
  } catch (err) {
    console.warn(`[creator] pnpm install failed in ${appDir}: ${err.message}`);
  }
}

// ── Main create function ─────────────────────────────────────────────────────

/**
 * Main creation function. Reads state and scaffolds a new custom app.
 *
 * @param {string} statePath - Absolute path to state.json
 * @param {{ name: string }} options - Must include the app name
 */
export async function create(statePath, options = {}) {
  const { name: appName } = options;

  if (!appName) {
    throw new Error('App name is required. Use --name <app-name>');
  }

  // Read state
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

  // Ensure packageName defaults
  if (!state.packageName) {
    state.packageName = state.packageName || state.name || '@coresmith/core';
  }

  // Check if app already exists
  const appDir = join(projectRoot, 'apps', appName);
  if (existsSync(appDir)) {
    throw new Error(`App '${appName}' already exists at ${appDir}`);
  }

  // R1-R7: Scaffold the app
  const generatedFiles = scaffoldApp(projectRoot, appName, state);
  console.log(`[creator] Scaffolded custom app '${appName}' with ${generatedFiles.length} files`);

  // R8: Run pnpm install
  runPnpmInstall(appDir);

  // R9: Update state.json — append to customApps array
  const currentCustomApps = state.customApps || [];
  if (!currentCustomApps.includes(appName)) {
    updateState(projectRoot, { customApps: [...currentCustomApps, appName] });
  }

  console.log(`CREATE_COMPLETE`);
  console.log(`Created custom app: apps/${appName}/`);
  console.log('Generated files:');
  for (const file of generatedFiles) {
    console.log(`  ${file}`);
  }
}
