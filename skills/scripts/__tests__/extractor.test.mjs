import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import { writeFileSync, mkdirSync, existsSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  copyDirectories,
  rewriteImports,
  rewriteAllImports,
  transformRouterContent,
  generateBaseAppRouter,
  processRouter,
  generateCorePackageJson,
  generateCoreViteConfig,
  generateCoreIndex,
  generateWorkspaceYaml,
  generateBaseAppPackageJson,
  generateBaseAppViteConfig,
  generateBaseAppMain,
  generateBaseAppAppVue,
  generateBaseAppIndexHtml,
  generateBaseApp,
  extract,
} from '../lib/extractor.mjs';
import { writeState, getStatePath } from '../lib/state.mjs';

// ── Temp project scaffold ────────────────────────────────────────────────────

const TEST_ROOT = join(process.cwd(), '.tmp-test-extractor');

function scaffold(files = {}) {
  mkdirSync(TEST_ROOT, { recursive: true });

  for (const [relPath, content] of Object.entries(files)) {
    const fullPath = join(TEST_ROOT, relPath);
    const parent = fullPath.replace(/[/\\][^/\\]+$/, '');
    mkdirSync(parent, { recursive: true });
    writeFileSync(fullPath, content, 'utf-8');
  }
}

function cleanup() {
  if (existsSync(TEST_ROOT)) {
    rmSync(TEST_ROOT, { recursive: true, force: true });
  }
}

function readFile(relPath) {
  return readFileSync(join(TEST_ROOT, relPath), 'utf-8');
}

// ── Tests ────────────────────────────────────────────────────────────────────

describe('extractor.mjs', () => {
  beforeEach(cleanup);
  afterEach(cleanup);

  // ── R1: copyDirectories ─────────────────────────────────────────────────

  describe('copyDirectories()', () => {
    it('should copy confirmed directories from src/ to packages/core/src/', () => {
      scaffold({
        'src/api/request.ts': 'export const request = () => {}',
        'src/api/types.ts': 'export type Req = {}',
        'src/types/user.ts': 'export interface User { id: string }',
        'src/composables/useAuth.ts': 'export function useAuth() {}',
        'src/views/Home.vue': '<template><div>Home</div></template>',
      });

      const result = copyDirectories(TEST_ROOT, ['api', 'types', 'composables']);

      assert.deepStrictEqual(result.copiedDirs.sort(), ['api', 'composables', 'types']);
      assert.strictEqual(result.fileCounts.api, 2);
      assert.strictEqual(result.fileCounts.types, 1);
      assert.strictEqual(result.fileCounts.composables, 1);

      // Verify copied files exist
      assert.ok(existsSync(join(TEST_ROOT, 'packages', 'core', 'src', 'api', 'request.ts')));
      assert.ok(existsSync(join(TEST_ROOT, 'packages', 'core', 'src', 'api', 'types.ts')));
      assert.ok(existsSync(join(TEST_ROOT, 'packages', 'core', 'src', 'types', 'user.ts')));
      assert.ok(existsSync(join(TEST_ROOT, 'packages', 'core', 'src', 'composables', 'useAuth.ts')));
    });

    it('should NOT modify or delete original src/ files', () => {
      scaffold({
        'src/api/request.ts': 'export const request = () => {}',
      });

      copyDirectories(TEST_ROOT, ['api']);

      // Original must still exist and be unchanged
      assert.ok(existsSync(join(TEST_ROOT, 'src', 'api', 'request.ts')));
      const original = readFileSync(join(TEST_ROOT, 'src', 'api', 'request.ts'), 'utf-8');
      assert.strictEqual(original, 'export const request = () => {}');
    });

    it('should preserve nested directory structure', () => {
      scaffold({
        'src/api/v1/users.ts': 'export const getUsers = () => {}',
        'src/api/v2/users.ts': 'export const getUsersV2 = () => {}',
        'src/api/auth.ts': 'export const login = () => {}',
      });

      const result = copyDirectories(TEST_ROOT, ['api']);
      assert.strictEqual(result.fileCounts.api, 3);
      assert.ok(existsSync(join(TEST_ROOT, 'packages', 'core', 'src', 'api', 'v1', 'users.ts')));
      assert.ok(existsSync(join(TEST_ROOT, 'packages', 'core', 'src', 'api', 'v2', 'users.ts')));
      assert.ok(existsSync(join(TEST_ROOT, 'packages', 'core', 'src', 'api', 'auth.ts')));
    });

    it('should skip directories that do not exist in src/', () => {
      scaffold({
        'src/api/request.ts': 'export const request = () => {}',
      });

      const result = copyDirectories(TEST_ROOT, ['api', 'nonexistent']);
      assert.deepStrictEqual(result.copiedDirs, ['api']);
      assert.strictEqual(result.fileCounts.api, 1);
    });

    it('should handle empty confirmedDirs', () => {
      scaffold({});
      const result = copyDirectories(TEST_ROOT, []);
      assert.deepStrictEqual(result.copiedDirs, []);
      assert.deepStrictEqual(result.fileCounts, {});
    });
  });

  // ── R2: rewriteImports ─────────────────────────────────────────────────

  describe('rewriteImports()', () => {
    const packageName = '@my-lib/core';
    const aliasPattern = '@/';
    const confirmedDirs = ['api', 'types', 'composables', 'router'];

    it('should rewrite standard import from alias', () => {
      const input = `import { request } from '@/api/request';`;
      const result = rewriteImports(input, aliasPattern, packageName, confirmedDirs);
      assert.strictEqual(result, `import { request } from '${packageName}/api/request';`);
    });

    it('should rewrite default import', () => {
      const input = `import request from '@/api/request';`;
      const result = rewriteImports(input, aliasPattern, packageName, confirmedDirs);
      assert.strictEqual(result, `import request from '${packageName}/api/request';`);
    });

    it('should rewrite named imports', () => {
      const input = `import { useAuth, useUser } from '@/composables/useAuth';`;
      const result = rewriteImports(input, aliasPattern, packageName, confirmedDirs);
      assert.strictEqual(result, `import { useAuth, useUser } from '${packageName}/composables/useAuth';`);
    });

    it('should rewrite type imports', () => {
      const input = `import type { User } from '@/types/user';`;
      const result = rewriteImports(input, aliasPattern, packageName, confirmedDirs);
      assert.strictEqual(result, `import type { User } from '${packageName}/types/user';`);
    });

    it('should rewrite dynamic imports', () => {
      const input = `const mod = import('@/api/request');`;
      const result = rewriteImports(input, aliasPattern, packageName, confirmedDirs);
      assert.strictEqual(result, `const mod = import('${packageName}/api/request');`);
    });

    it('should rewrite re-exports', () => {
      const input = `export { request } from '@/api/request';`;
      const result = rewriteImports(input, aliasPattern, packageName, confirmedDirs);
      assert.strictEqual(result, `export { request } from '${packageName}/api/request';`);
    });

    it('should rewrite star exports', () => {
      const input = `export * from '@/types/user';`;
      const result = rewriteImports(input, aliasPattern, packageName, confirmedDirs);
      assert.strictEqual(result, `export * from '${packageName}/types/user';`);
    });

    it('should NOT rewrite imports to non-extracted directories', () => {
      const input = `import Home from '@/views/Home.vue';`;
      const result = rewriteImports(input, aliasPattern, packageName, confirmedDirs);
      assert.strictEqual(result, input); // unchanged
    });

    it('should handle ~ alias pattern', () => {
      const input = `import { request } from '~/api/request';`;
      const result = rewriteImports(input, '~/', packageName, confirmedDirs);
      assert.strictEqual(result, `import { request } from '${packageName}/api/request';`);
    });

    it('should handle multiple imports in the same file', () => {
      const input = [
        `import { request } from '@/api/request';`,
        `import type { User } from '@/types/user';`,
        `import Home from '@/views/Home.vue';`,
      ].join('\n');

      const result = rewriteImports(input, aliasPattern, packageName, confirmedDirs);
      assert.ok(result.includes(`'${packageName}/api/request'`));
      assert.ok(result.includes(`'${packageName}/types/user'`));
      assert.ok(result.includes(`'@/views/Home.vue'`)); // unchanged
    });

    it('should return content unchanged when confirmedDirs is empty', () => {
      const input = `import { request } from '@/api/request';`;
      const result = rewriteImports(input, aliasPattern, packageName, []);
      assert.strictEqual(result, input);
    });

    it('should handle imports without subpath (direct module)', () => {
      const input = `import { foo } from '@/api';`;
      const result = rewriteImports(input, aliasPattern, packageName, confirmedDirs);
      assert.strictEqual(result, `import { foo } from '${packageName}/api';`);
    });
  });

  describe('rewriteAllImports()', () => {
    it('should rewrite imports in all .ts, .js, .vue files', () => {
      scaffold({
        'src/api/request.ts': `import { ref } from '@/composables/useAuth';`,
        'src/api/helper.js': `import { User } from '@/types/user';`,
        'src/composables/useAuth.ts': `export function useAuth() {}`,
        'src/types/user.ts': `export interface User { id: string }`,
      });

      copyDirectories(TEST_ROOT, ['api', 'composables', 'types']);
      const count = rewriteAllImports(TEST_ROOT, ['api', 'composables', 'types'], '@/', '@my-lib/core');

      assert.strictEqual(count, 2); // request.ts and helper.js were rewritten

      const requestContent = readFile('packages/core/src/api/request.ts');
      assert.ok(requestContent.includes('@my-lib/core/composables/useAuth'));
    });

    it('should not rewrite .json or .css files', () => {
      scaffold({
        'src/api/config.json': `{"key": "@/types/user"}`,
        'src/api/styles.css': `@import "@/types/theme";`,
      });

      copyDirectories(TEST_ROOT, ['api']);
      const count = rewriteAllImports(TEST_ROOT, ['api'], '@/', '@my-lib/core');
      assert.strictEqual(count, 0);
    });
  });

  // ── R3: Router transformation ───────────────────────────────────────────

  describe('transformRouterContent()', () => {
    it('should rename routes to baseRoutes with export', () => {
      const input = `
import { createRouter, createWebHistory } from 'vue-router';

const routes = [
  { path: '/', component: Home },
  { path: '/about', component: About },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

export default router;
`;
      const result = transformRouterContent(input);

      assert.ok(result.includes('export const baseRoutes'), `Expected baseRoutes export: ${result}`);
      assert.ok(!result.includes('const router = createRouter'), `Should not contain router creation: ${result}`);
      assert.ok(!result.includes('export default router'), `Should not contain default export: ${result}`);
      assert.ok(result.includes('import { createRouter'), 'Should keep imports');
      assert.ok(result.includes('{ path: \'/\''), 'Should keep route definitions');
    });

    it('should handle typed routes array', () => {
      const input = `
import type { RouteRecordRaw } from 'vue-router';

const routes: RouteRecordRaw[] = [
  { path: '/', component: Home },
];

const router = createRouter({ history: createWebHistory(), routes });
export default router;
`;
      const result = transformRouterContent(input);
      assert.ok(result.includes('export const baseRoutes'));
      assert.ok(!result.includes('export default router'));
    });

    it('should handle export default createRouter pattern', () => {
      const input = `
const routes = [{ path: '/', component: Home }];
export default createRouter({ history: createWebHistory(), routes });
`;
      const result = transformRouterContent(input);
      assert.ok(result.includes('export const baseRoutes'));
      assert.ok(!result.includes('export default createRouter'));
    });

    it('should handle nested parentheses (createWebHistory) inside createRouter', () => {
      const input = `
import { createRouter, createWebHistory } from 'vue-router';

const routes = [
  { path: '/', component: Home },
  { path: '/about', component: About },
];

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
});

export default router;
`;
      const result = transformRouterContent(input);

      assert.ok(result.includes('export const baseRoutes'), `Expected baseRoutes export: ${result}`);
      assert.ok(
        !result.includes('const router = createRouter'),
        `Should not contain router creation: ${result}`,
      );
      assert.ok(
        !result.includes('createWebHistory('),
        `Should remove createRouter block containing createWebHistory(): ${result}`,
      );
      assert.ok(
        !result.includes('export default router'),
        `Should not contain default export: ${result}`,
      );
      assert.ok(result.includes('{ path: \'/\''), 'Should keep route definitions');
    });
  });

  describe('generateBaseAppRouter()', () => {
    it('should generate router with vue-router and baseRoutes import', () => {
      const result = generateBaseAppRouter('@my-lib/core', 'static');

      assert.ok(result.includes(`import { baseRoutes } from '@my-lib/core'`));
      assert.ok(result.includes('createRouter'));
      assert.ok(result.includes('createWebHistory'));
      assert.ok(result.includes('routes: baseRoutes'));
      assert.ok(result.includes('export default router'));
    });

    it('should add dynamic registration guidance for dynamic router type', () => {
      const result = generateBaseAppRouter('@my-lib/core', 'dynamic');
      assert.ok(result.includes('dynamic route registration'));
      assert.ok(result.includes('router.addRoute()'));
    });

    it('should add dynamic registration guidance for mixed router type', () => {
      const result = generateBaseAppRouter('@my-lib/core', 'mixed');
      assert.ok(result.includes('dynamic route registration'));
    });

    it('should not add dynamic guidance for static router', () => {
      const result = generateBaseAppRouter('@my-lib/core', 'static');
      assert.ok(!result.includes('dynamic route registration'));
    });
  });

  describe('processRouter()', () => {
    it('should transform copied router and return base-app router content', () => {
      scaffold({
        'src/router/index.ts': `
import { createRouter, createWebHistory } from 'vue-router';
const routes = [{ path: '/', component: Home }];
const router = createRouter({ history: createWebHistory(), routes });
export default router;
`,
      });

      // Copy first, then process
      copyDirectories(TEST_ROOT, ['router']);

      const result = processRouter(TEST_ROOT, '@my-lib/core', 'static');

      assert.strictEqual(result.transformed, true);
      assert.ok(result.baseAppRouter);
      assert.ok(result.baseAppRouter.includes(`import { baseRoutes } from '@my-lib/core'`));

      // Verify the core router was modified
      const coreRouter = readFile('packages/core/src/router/index.ts');
      assert.ok(coreRouter.includes('export const baseRoutes'));
      assert.ok(!coreRouter.includes('export default router'));
    });

    it('should handle missing router directory', () => {
      scaffold({});
      const result = processRouter(TEST_ROOT, '@my-lib/core', 'static');
      assert.strictEqual(result.transformed, false);
      assert.strictEqual(result.baseAppRouter, null);
    });
  });

  // ── R4: generateCorePackageJson ─────────────────────────────────────────

  describe('generateCorePackageJson()', () => {
    it('should generate correct package.json with all dependencies', () => {
      const state = {
        packageName: '@my-lib/core',
        dependencies: {
          vue: '^3.4.0',
          'vue-router': '^4.3.0',
          pinia: '^2.1.0',
        },
        uiFramework: { name: 'element-plus', version: '^2.7.0' },
      };

      const result = JSON.parse(generateCorePackageJson(state));

      assert.strictEqual(result.name, '@my-lib/core');
      assert.strictEqual(result.version, '0.1.0');
      assert.strictEqual(result.type, 'module');
      assert.strictEqual(result.main, './dist/index.cjs');
      assert.strictEqual(result.module, './dist/index.js');
      assert.strictEqual(result.types, './dist/index.d.ts');

      assert.strictEqual(result.peerDependencies.vue, '^3.4.0');
      assert.strictEqual(result.peerDependencies['vue-router'], '^4.3.0');
      assert.strictEqual(result.peerDependencies.pinia, '^2.1.0');
      assert.strictEqual(result.peerDependencies['element-plus'], '^2.7.0');

      assert.strictEqual(result.devDependencies.vite, '^5.0.0');
      assert.strictEqual(result.devDependencies['vite-plugin-dts'], '^3.0.0');
    });

    it('should omit missing dependencies from peerDependencies', () => {
      const state = {
        packageName: '@my-lib/core',
        dependencies: { vue: '^3.4.0' },
        uiFramework: null,
      };

      const result = JSON.parse(generateCorePackageJson(state));

      assert.strictEqual(result.peerDependencies.vue, '^3.4.0');
      assert.strictEqual(result.peerDependencies['vue-router'], undefined);
      assert.strictEqual(result.peerDependencies.pinia, undefined);
    });

    it('should include UI framework peer dependency when present', () => {
      const state = {
        packageName: '@my-lib/core',
        dependencies: { vue: '^3.4.0' },
        uiFramework: { name: 'naive-ui', version: '^2.38.0' },
      };

      const result = JSON.parse(generateCorePackageJson(state));
      assert.strictEqual(result.peerDependencies['naive-ui'], '^2.38.0');
    });
  });

  // ── R5: generateCoreViteConfig ──────────────────────────────────────────

  describe('generateCoreViteConfig()', () => {
    it('should generate vite config with library mode and all externals', () => {
      const state = {
        dependencies: { vue: '^3.4.0', 'vue-router': '^4.3.0', pinia: '^2.1.0' },
        uiFramework: { name: 'element-plus', version: '^2.7.0' },
      };

      const result = generateCoreViteConfig(state);

      assert.ok(result.includes("from 'vite'"));
      assert.ok(result.includes("from 'vite-plugin-dts'"));
      assert.ok(result.includes("from 'node:path'"));
      assert.ok(result.includes('rollupTypes: true'));
      assert.ok(result.includes("formats: ['es', 'cjs']"));
      assert.ok(result.includes("'vue'"));
      assert.ok(result.includes("'vue-router'"));
      assert.ok(result.includes("'pinia'"));
      assert.ok(result.includes("'element-plus'"));
    });

    it('should omit externals for missing dependencies', () => {
      const state = {
        dependencies: { vue: '^3.4.0' },
        uiFramework: null,
      };

      const result = generateCoreViteConfig(state);
      assert.ok(result.includes("'vue'"));
      assert.ok(!result.includes("'vue-router'"));
      assert.ok(!result.includes("'pinia'"));
    });
  });

  // ── R6: generateCoreIndex ───────────────────────────────────────────────

  describe('generateCoreIndex()', () => {
    it('should generate aggregate re-exports for all directories', () => {
      const result = generateCoreIndex(['api', 'types', 'composables']);

      assert.ok(result.includes("export * from './api'"));
      assert.ok(result.includes("export * from './types'"));
      assert.ok(result.includes("export * from './composables'"));
    });

    it('should sort directories alphabetically', () => {
      const result = generateCoreIndex(['types', 'api', 'composables']);
      const lines = result.trim().split('\n');
      assert.ok(lines[0].includes("'./api'"));
      assert.ok(lines[1].includes("'./composables'"));
      assert.ok(lines[2].includes("'./types'"));
    });

    it('should handle single directory', () => {
      const result = generateCoreIndex(['api']);
      assert.strictEqual(result.trim(), "export * from './api'");
    });
  });

  // ── R7: generateWorkspaceYaml ───────────────────────────────────────────

  describe('generateWorkspaceYaml()', () => {
    it('should create pnpm-workspace.yaml when it does not exist', () => {
      scaffold({});
      const result = generateWorkspaceYaml(TEST_ROOT);

      assert.strictEqual(result, 'created');
      const content = readFile('pnpm-workspace.yaml');
      assert.ok(content.includes('packages/*'));
      assert.ok(content.includes('apps/*'));
    });

    it('should return unchanged when file already has both entries', () => {
      scaffold({
        'pnpm-workspace.yaml': `packages:\n  - "packages/*"\n  - "apps/*"\n`,
      });

      const result = generateWorkspaceYaml(TEST_ROOT);
      assert.strictEqual(result, 'unchanged');
    });

    it('should update file missing apps/* entry', () => {
      scaffold({
        'pnpm-workspace.yaml': `packages:\n  - "packages/*"\n`,
      });

      const result = generateWorkspaceYaml(TEST_ROOT);
      assert.strictEqual(result, 'updated');
      const content = readFile('pnpm-workspace.yaml');
      assert.ok(content.includes('packages/*'));
      assert.ok(content.includes('apps/*'));
    });

    it('should update file missing packages/* entry', () => {
      scaffold({
        'pnpm-workspace.yaml': `packages:\n  - "apps/*"\n`,
      });

      const result = generateWorkspaceYaml(TEST_ROOT);
      assert.strictEqual(result, 'updated');
      const content = readFile('pnpm-workspace.yaml');
      assert.ok(content.includes('packages/*'));
    });
  });

  // ── R8: Base app generation ─────────────────────────────────────────────

  describe('generateBaseAppPackageJson()', () => {
    it('should generate base-app package.json with workspace dep on core package', () => {
      const state = {
        packageName: '@my-lib/core',
        dependencies: { vue: '^3.4.0', 'vue-router': '^4.3.0', pinia: '^2.1.0' },
        uiFramework: { name: 'element-plus', version: '^2.7.0' },
      };

      const result = JSON.parse(generateBaseAppPackageJson(state));

      assert.strictEqual(result.name, 'base-app');
      assert.strictEqual(result.private, true);
      assert.strictEqual(result.dependencies['@my-lib/core'], 'workspace:*');
      assert.strictEqual(result.dependencies.vue, '^3.4.0');
      assert.strictEqual(result.dependencies.pinia, '^2.1.0');
      assert.strictEqual(result.dependencies['element-plus'], '^2.7.0');
      assert.strictEqual(result.devDependencies['@vitejs/plugin-vue'], '^5.0.0');
    });
  });

  describe('generateBaseAppViteConfig()', () => {
    it('should generate vite config with alias pattern from state', () => {
      const state = { aliasPattern: '@/' };
      const result = generateBaseAppViteConfig(state);

      assert.ok(result.includes("'@/'"));
      assert.ok(result.includes('resolve(__dirname'));
      assert.ok(result.includes('vue()'));
      assert.ok(result.includes('port: 3000'));
    });

    it('should handle ~ alias pattern', () => {
      const state = { aliasPattern: '~/' };
      const result = generateBaseAppViteConfig(state);
      assert.ok(result.includes("'~/'"));
    });
  });

  describe('generateBaseAppMain()', () => {
    it('should generate main.ts with Vue app bootstrap', () => {
      const state = { dependencies: { vue: '^3.4.0' } };
      const result = generateBaseAppMain(state);

      assert.ok(result.includes("import { createApp } from 'vue'"));
      assert.ok(result.includes("import App from './App.vue'"));
      assert.ok(result.includes("import router from './router'"));
      assert.ok(result.includes('app.use(router)'));
      assert.ok(result.includes("app.mount('#app')"));
      assert.ok(!result.includes('pinia'));
    });

    it('should include Pinia setup when pinia is in dependencies', () => {
      const state = { dependencies: { vue: '^3.4.0', pinia: '^2.1.0' } };
      const result = generateBaseAppMain(state);

      assert.ok(result.includes("import { createPinia } from 'pinia'"));
      assert.ok(result.includes('app.use(createPinia())'));
    });
  });

  describe('generateBaseAppAppVue()', () => {
    it('should generate App.vue with router-view', () => {
      const result = generateBaseAppAppVue();
      assert.ok(result.includes('<router-view'));
    });
  });

  describe('generateBaseAppIndexHtml()', () => {
    it('should generate standard Vite HTML entry', () => {
      const result = generateBaseAppIndexHtml();
      assert.ok(result.includes('<!DOCTYPE html>'));
      assert.ok(result.includes('id="app"'));
      assert.ok(result.includes('/src/main.ts'));
    });
  });

  describe('generateBaseApp()', () => {
    it('should write all base-app files', () => {
      scaffold({});
      const state = {
        packageName: '@my-lib/core',
        dependencies: { vue: '^3.4.0' },
        aliasPattern: '@/',
        uiFramework: null,
      };

      const files = generateBaseApp(TEST_ROOT, state, 'mock-router-content');

      assert.ok(files.includes('apps/base-app/package.json'));
      assert.ok(files.includes('apps/base-app/vite.config.ts'));
      assert.ok(files.includes('apps/base-app/src/main.ts'));
      assert.ok(files.includes('apps/base-app/src/App.vue'));
      assert.ok(files.includes('apps/base-app/src/router/index.ts'));
      assert.ok(files.includes('apps/base-app/index.html'));

      // Verify files exist on disk
      assert.ok(existsSync(join(TEST_ROOT, 'apps', 'base-app', 'package.json')));
      assert.ok(existsSync(join(TEST_ROOT, 'apps', 'base-app', 'vite.config.ts')));
      assert.ok(existsSync(join(TEST_ROOT, 'apps', 'base-app', 'src', 'main.ts')));
      assert.ok(existsSync(join(TEST_ROOT, 'apps', 'base-app', 'src', 'App.vue')));
      assert.ok(existsSync(join(TEST_ROOT, 'apps', 'base-app', 'src', 'router', 'index.ts')));
      assert.ok(existsSync(join(TEST_ROOT, 'apps', 'base-app', 'index.html')));
    });

    it('should not generate router file when content is null', () => {
      scaffold({});
      const state = {
        packageName: '@my-lib/core',
        dependencies: { vue: '^3.4.0' },
        aliasPattern: '@/',
      };

      const files = generateBaseApp(TEST_ROOT, state, null);

      assert.ok(!files.includes('apps/base-app/src/router/index.ts'));
      assert.ok(!existsSync(join(TEST_ROOT, 'apps', 'base-app', 'src', 'router', 'index.ts')));
    });
  });

  // ── Main extract() integration ─────────────────────────────────────────

  describe('extract()', () => {
    it('should perform full extraction end-to-end', async () => {
      scaffold({
        'src/api/request.ts': `import { ref } from '@/composables/useAuth';\nexport const request = () => {};`,
        'src/api/auth.ts': `import type { User } from '@/types/user';\nexport const login = () => {};`,
        'src/types/user.ts': `export interface User { id: string; name: string; }`,
        'src/composables/useAuth.ts': `export function useAuth() { return {}; }`,
        'src/views/Home.vue': `<template><div>Home</div></template>`,
        'package.json': JSON.stringify({
          dependencies: { vue: '^3.4.0', 'vue-router': '^4.3.0', pinia: '^2.1.0', 'element-plus': '^2.7.0' },
        }),
      });

      const state = {
        projectRoot: TEST_ROOT,
        confirmedDirs: ['api', 'types', 'composables'],
        packageName: '@my-lib/core',
        aliasPattern: '@/',
        routerType: 'static',
        dependencies: { vue: '^3.4.0', 'vue-router': '^4.3.0', pinia: '^2.1.0' },
        uiFramework: { name: 'element-plus', version: '^2.7.0' },
      };

      const statePath = getStatePath(TEST_ROOT);
      const stateDir = statePath.replace(/[/\\][^/\\]+$/, '');
      mkdirSync(stateDir, { recursive: true });
      writeFileSync(statePath, JSON.stringify(state), 'utf-8');

      await extract(statePath);

      // Verify copied directories
      assert.ok(existsSync(join(TEST_ROOT, 'packages', 'core', 'src', 'api', 'request.ts')));
      assert.ok(existsSync(join(TEST_ROOT, 'packages', 'core', 'src', 'types', 'user.ts')));
      assert.ok(existsSync(join(TEST_ROOT, 'packages', 'core', 'src', 'composables', 'useAuth.ts')));

      // Verify imports were rewritten
      const apiContent = readFile('packages/core/src/api/request.ts');
      assert.ok(apiContent.includes('@my-lib/core/composables/useAuth'));

      const authContent = readFile('packages/core/src/api/auth.ts');
      assert.ok(authContent.includes('@my-lib/core/types/user'));

      // Verify original files are untouched
      const origApi = readFile('src/api/request.ts');
      assert.ok(origApi.includes('@/composables/useAuth'));

      // Verify generated config files
      assert.ok(existsSync(join(TEST_ROOT, 'packages', 'core', 'package.json')));
      const corePkg = JSON.parse(readFile('packages/core/package.json'));
      assert.strictEqual(corePkg.name, '@my-lib/core');

      assert.ok(existsSync(join(TEST_ROOT, 'packages', 'core', 'vite.config.ts')));
      const coreVite = readFile('packages/core/vite.config.ts');
      assert.ok(coreVite.includes('library mode') || coreVite.includes("formats: ['es', 'cjs']"));

      assert.ok(existsSync(join(TEST_ROOT, 'packages', 'core', 'src', 'index.ts')));
      const coreIndex = readFile('packages/core/src/index.ts');
      assert.ok(coreIndex.includes("export * from './api'"));

      // Verify pnpm-workspace.yaml
      assert.ok(existsSync(join(TEST_ROOT, 'pnpm-workspace.yaml')));
      const workspace = readFile('pnpm-workspace.yaml');
      assert.ok(workspace.includes('packages/*'));
      assert.ok(workspace.includes('apps/*'));

      // Verify base-app files
      assert.ok(existsSync(join(TEST_ROOT, 'apps', 'base-app', 'package.json')));
      assert.ok(existsSync(join(TEST_ROOT, 'apps', 'base-app', 'vite.config.ts')));
      assert.ok(existsSync(join(TEST_ROOT, 'apps', 'base-app', 'src', 'main.ts')));
      assert.ok(existsSync(join(TEST_ROOT, 'apps', 'base-app', 'src', 'App.vue')));
      assert.ok(existsSync(join(TEST_ROOT, 'apps', 'base-app', 'index.html')));
    });

    it('should handle extraction with router', async () => {
      scaffold({
        'src/api/request.ts': `export const request = () => {};`,
        'src/router/index.ts': `
import { createRouter, createWebHistory } from 'vue-router';
const routes = [{ path: '/', component: Home }];
const router = createRouter({ history: createWebHistory(), routes });
export default router;
`,
        'package.json': JSON.stringify({ dependencies: { vue: '^3.4.0', 'vue-router': '^4.3.0' } }),
      });

      const state = {
        projectRoot: TEST_ROOT,
        confirmedDirs: ['api', 'router'],
        packageName: '@my-lib/core',
        aliasPattern: '@/',
        routerType: 'static',
        dependencies: { vue: '^3.4.0', 'vue-router': '^4.3.0' },
        uiFramework: null,
      };

      const statePath = getStatePath(TEST_ROOT);
      const stateDir = statePath.replace(/[/\\][^/\\]+$/, '');
      mkdirSync(stateDir, { recursive: true });
      writeFileSync(statePath, JSON.stringify(state), 'utf-8');

      await extract(statePath);

      // Verify router was transformed
      const coreRouter = readFile('packages/core/src/router/index.ts');
      assert.ok(coreRouter.includes('export const baseRoutes'));
      assert.ok(!coreRouter.includes('export default router'));

      // Verify base-app router was generated
      assert.ok(existsSync(join(TEST_ROOT, 'apps', 'base-app', 'src', 'router', 'index.ts')));
      const baseAppRouter = readFile('apps/base-app/src/router/index.ts');
      assert.ok(baseAppRouter.includes(`import { baseRoutes } from '@my-lib/core'`));
      assert.ok(baseAppRouter.includes('export default router'));
    });

    it('should handle empty confirmedDirs gracefully', async () => {
      scaffold({
        'package.json': JSON.stringify({ dependencies: { vue: '^3.4.0' } }),
      });

      const state = {
        projectRoot: TEST_ROOT,
        confirmedDirs: [],
        packageName: '@my-lib/core',
        aliasPattern: '@/',
        routerType: 'static',
        dependencies: { vue: '^3.4.0' },
        uiFramework: null,
      };

      const statePath = getStatePath(TEST_ROOT);
      const stateDir = statePath.replace(/[/\\][^/\\]+$/, '');
      mkdirSync(stateDir, { recursive: true });
      writeFileSync(statePath, JSON.stringify(state), 'utf-8');

      // Should not throw
      await extract(statePath);
    });

    it('should throw when state file is missing', async () => {
      await assert.rejects(
        () => extract('/nonexistent/state.json'),
        /Failed to read state file/,
      );
    });

    it('should handle no UI framework', async () => {
      scaffold({
        'src/api/request.ts': `export const request = () => {};`,
        'package.json': JSON.stringify({ dependencies: { vue: '^3.4.0' } }),
      });

      const state = {
        projectRoot: TEST_ROOT,
        confirmedDirs: ['api'],
        packageName: '@my-lib/core',
        aliasPattern: '@/',
        routerType: 'static',
        dependencies: { vue: '^3.4.0' },
        uiFramework: null,
      };

      const statePath = getStatePath(TEST_ROOT);
      const stateDir = statePath.replace(/[/\\][^/\\]+$/, '');
      mkdirSync(stateDir, { recursive: true });
      writeFileSync(statePath, JSON.stringify(state), 'utf-8');

      await extract(statePath);

      const corePkg = JSON.parse(readFile('packages/core/package.json'));
      assert.strictEqual(corePkg.peerDependencies.vue, '^3.4.0');
      // Should not have UI framework in peer deps
      const peerKeys = Object.keys(corePkg.peerDependencies);
      assert.ok(!peerKeys.includes('element-plus'));
      assert.ok(!peerKeys.includes('naive-ui'));
    });

    it('should generate base-app with Pinia when present in dependencies', async () => {
      scaffold({
        'src/api/request.ts': `export const request = () => {};`,
        'package.json': JSON.stringify({ dependencies: { vue: '^3.4.0', pinia: '^2.1.0' } }),
      });

      const state = {
        projectRoot: TEST_ROOT,
        confirmedDirs: ['api'],
        packageName: '@my-lib/core',
        aliasPattern: '@/',
        routerType: 'static',
        dependencies: { vue: '^3.4.0', pinia: '^2.1.0' },
        uiFramework: null,
      };

      const statePath = getStatePath(TEST_ROOT);
      const stateDir = statePath.replace(/[/\\][^/\\]+$/, '');
      mkdirSync(stateDir, { recursive: true });
      writeFileSync(statePath, JSON.stringify(state), 'utf-8');

      await extract(statePath);

      const mainContent = readFile('apps/base-app/src/main.ts');
      assert.ok(mainContent.includes('createPinia'));
      assert.ok(mainContent.includes('app.use(createPinia())'));
    });

    it('should handle dynamic router type with guidance comments', async () => {
      scaffold({
        'src/api/request.ts': `export const request = () => {};`,
        'src/router/index.ts': `
import { createRouter } from 'vue-router';
const routes = [{ path: '/', component: Home }];
const router = createRouter({ routes });
router.addRoute({ path: '/admin', component: Admin });
export default router;
`,
        'package.json': JSON.stringify({ dependencies: { vue: '^3.4.0', 'vue-router': '^4.3.0' } }),
      });

      const state = {
        projectRoot: TEST_ROOT,
        confirmedDirs: ['api', 'router'],
        packageName: '@my-lib/core',
        aliasPattern: '@/',
        routerType: 'dynamic',
        dependencies: { vue: '^3.4.0', 'vue-router': '^4.3.0' },
        uiFramework: null,
      };

      const statePath = getStatePath(TEST_ROOT);
      const stateDir = statePath.replace(/[/\\][^/\\]+$/, '');
      mkdirSync(stateDir, { recursive: true });
      writeFileSync(statePath, JSON.stringify(state), 'utf-8');

      await extract(statePath);

      const baseAppRouter = readFile('apps/base-app/src/router/index.ts');
      assert.ok(baseAppRouter.includes('dynamic route registration'));
      assert.ok(baseAppRouter.includes('router.addRoute()'));
    });

    it('should use fallback state fields (detectedDirs, name) when confirmedDirs/packageName absent', async () => {
      scaffold({
        'src/api/request.ts': `export const request = () => {};`,
        'package.json': JSON.stringify({ dependencies: { vue: '^3.4.0' } }),
      });

      const state = {
        projectRoot: TEST_ROOT,
        detectedDirs: ['api'],
        name: '@fallback/core',
        aliasPattern: '@/',
        routerType: 'static',
        dependencies: { vue: '^3.4.0' },
        uiFramework: null,
      };

      const statePath = getStatePath(TEST_ROOT);
      const stateDir = statePath.replace(/[/\\][^/\\]+$/, '');
      mkdirSync(stateDir, { recursive: true });
      writeFileSync(statePath, JSON.stringify(state), 'utf-8');

      await extract(statePath);

      // Should have used detectedDirs as fallback
      assert.ok(existsSync(join(TEST_ROOT, 'packages', 'core', 'src', 'api', 'request.ts')));

      // Should have used name as fallback for packageName
      const corePkg = JSON.parse(readFile('packages/core/package.json'));
      assert.strictEqual(corePkg.name, '@fallback/core');
    });
  });
});
