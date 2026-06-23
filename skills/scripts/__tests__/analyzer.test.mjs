import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import { writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import {
  scanSrcDirs,
  detectUiFramework,
  detectAliasPattern,
  detectRouterType,
  detectPackageManager,
  analyze,
} from '../lib/analyzer.mjs';
import { getStatePath, readState } from '../lib/state.mjs';

// ── Temp project scaffold ────────────────────────────────────────────────────

const TEST_ROOT = join(process.cwd(), '.tmp-test-analyzer');

function scaffold(dirs = [], files = {}) {
  mkdirSync(TEST_ROOT, { recursive: true });

  // Create src subdirectories
  for (const dir of dirs) {
    mkdirSync(join(TEST_ROOT, 'src', dir), { recursive: true });
  }

  // Create arbitrary files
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

// ── Tests ────────────────────────────────────────────────────────────────────

describe('analyzer.mjs', () => {
  beforeEach(cleanup);
  afterEach(cleanup);

  // ── R1: scanSrcDirs ──────────────────────────────────────────────────────

  describe('scanSrcDirs()', () => {
    it('should return empty arrays when src/ does not exist', () => {
      scaffold([]);
      const result = scanSrcDirs(TEST_ROOT);
      assert.deepStrictEqual(result, { detectedDirs: [], allSrcDirs: [] });
    });

    it('should detect extractable directories', () => {
      scaffold(['api', 'types', 'composables', 'utils', 'views', 'components', 'router']);
      const result = scanSrcDirs(TEST_ROOT);

      assert.ok(result.detectedDirs.includes('api'));
      assert.ok(result.detectedDirs.includes('types'));
      assert.ok(result.detectedDirs.includes('composables'));
      assert.ok(result.detectedDirs.includes('utils'));
      assert.ok(!result.detectedDirs.includes('views'));
      assert.ok(!result.detectedDirs.includes('components'));
      assert.ok(!result.detectedDirs.includes('router'));
    });

    it('should list all src directories', () => {
      scaffold(['api', 'views', 'components', 'router']);
      const result = scanSrcDirs(TEST_ROOT);

      assert.deepStrictEqual(result.allSrcDirs.sort(), ['api', 'components', 'router', 'views'].sort());
    });

    it('should handle extractable dirs: hooks, constants, interfaces, services, stores, store', () => {
      scaffold(['hooks', 'constants', 'interfaces', 'services', 'stores', 'store']);
      const result = scanSrcDirs(TEST_ROOT);

      for (const name of ['hooks', 'constants', 'interfaces', 'services', 'stores', 'store']) {
        assert.ok(result.detectedDirs.includes(name), `Expected ${name} to be detected`);
      }
    });

    it('should not include files, only directories', () => {
      scaffold(['api'], { 'src/main.ts': 'console.log()' });
      const result = scanSrcDirs(TEST_ROOT);

      assert.ok(!result.allSrcDirs.includes('main.ts'));
      assert.deepStrictEqual(result.allSrcDirs, ['api']);
    });

    it('should return empty for non-existent project root', () => {
      const result = scanSrcDirs('/nonexistent/path/that/should/not/exist');
      assert.deepStrictEqual(result, { detectedDirs: [], allSrcDirs: [] });
    });
  });

  // ── R2: detectUiFramework ────────────────────────────────────────────────

  describe('detectUiFramework()', () => {
    it('should return null when package.json does not exist', () => {
      scaffold([]);
      assert.strictEqual(detectUiFramework(TEST_ROOT), null);
    });

    it('should detect element-plus from dependencies', () => {
      scaffold([], {
        'package.json': JSON.stringify({
          dependencies: { 'element-plus': '^2.7.0', vue: '^3.4.0' },
        }),
      });
      const result = detectUiFramework(TEST_ROOT);
      assert.deepStrictEqual(result, { name: 'element-plus', version: '^2.7.0' });
    });

    it('should detect ant-design-vue from devDependencies', () => {
      scaffold([], {
        'package.json': JSON.stringify({
          devDependencies: { 'ant-design-vue': '^4.0.0' },
        }),
      });
      const result = detectUiFramework(TEST_ROOT);
      assert.deepStrictEqual(result, { name: 'ant-design-vue', version: '^4.0.0' });
    });

    it('should detect naive-ui', () => {
      scaffold([], {
        'package.json': JSON.stringify({
          dependencies: { 'naive-ui': '^2.38.0' },
        }),
      });
      assert.deepStrictEqual(detectUiFramework(TEST_ROOT), { name: 'naive-ui', version: '^2.38.0' });
    });

    it('should detect vant', () => {
      scaffold([], {
        'package.json': JSON.stringify({
          dependencies: { vant: '^4.8.0' },
        }),
      });
      assert.deepStrictEqual(detectUiFramework(TEST_ROOT), { name: 'vant', version: '^4.8.0' });
    });

    it('should detect arco-design', () => {
      scaffold([], {
        'package.json': JSON.stringify({
          dependencies: { '@arco-design/web-vue': '^2.55.0', 'arco-design': '^1.0.0' },
        }),
      });
      // arco-design is the expected key name
      assert.deepStrictEqual(detectUiFramework(TEST_ROOT), { name: 'arco-design', version: '^1.0.0' });
    });

    it('should return null when no UI framework is found', () => {
      scaffold([], {
        'package.json': JSON.stringify({
          dependencies: { vue: '^3.4.0' },
        }),
      });
      assert.strictEqual(detectUiFramework(TEST_ROOT), null);
    });

    it('should return null for invalid package.json', () => {
      scaffold([], {
        'package.json': 'not valid json{{{',
      });
      assert.strictEqual(detectUiFramework(TEST_ROOT), null);
    });
  });

  // ── R3: detectAliasPattern ───────────────────────────────────────────────

  describe('detectAliasPattern()', () => {
    it('should read alias from tsconfig.json paths', () => {
      scaffold([], {
        'tsconfig.json': JSON.stringify({
          compilerOptions: {
            paths: {
              '@/*': ['./src/*'],
            },
          },
        }),
      });
      assert.strictEqual(detectAliasPattern(TEST_ROOT), '@/');
    });

    it('should handle tsconfig with ~/* alias', () => {
      scaffold([], {
        'tsconfig.json': JSON.stringify({
          compilerOptions: {
            paths: {
              '~/*': ['./src/*'],
            },
          },
        }),
      });
      assert.strictEqual(detectAliasPattern(TEST_ROOT), '~/');
    });

    it('should read alias from vite.config.ts with object notation', () => {
      scaffold([], {
        'vite.config.ts': `
import { defineConfig } from 'vite';
export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
});
        `,
      });
      assert.strictEqual(detectAliasPattern(TEST_ROOT), '@/');
    });

    it('should read alias from vite.config.ts with array notation', () => {
      scaffold([], {
        'vite.config.ts': `
export default {
  resolve: {
    alias: [
      { find: '@/', replacement: path.resolve(__dirname, 'src') },
    ],
  },
};
        `,
      });
      assert.strictEqual(detectAliasPattern(TEST_ROOT), '@/');
    });

    it('should prefer tsconfig over vite.config', () => {
      scaffold([], {
        'tsconfig.json': JSON.stringify({
          compilerOptions: {
            paths: { '@/*': ['./src/*'] },
          },
        }),
        'vite.config.ts': `export default { resolve: { alias: { '~': 'src' } } }`,
      });
      assert.strictEqual(detectAliasPattern(TEST_ROOT), '@/');
    });

    it('should default to @/ with a warning when no config found', () => {
      scaffold([]);
      const result = detectAliasPattern(TEST_ROOT);
      assert.strictEqual(result, '@/');
    });

    it('should handle tsconfig with trailing commas', () => {
      scaffold([], {
        'tsconfig.json': `{
          "compilerOptions": {
            "paths": {
              "@/*": ["./src/*"],
            },
          },
        }`,
      });
      assert.strictEqual(detectAliasPattern(TEST_ROOT), '@/');
    });
  });

  // ── R4: detectRouterType ─────────────────────────────────────────────────

  describe('detectRouterType()', () => {
    it('should return static when router/ directory does not exist', () => {
      scaffold([]);
      assert.strictEqual(detectRouterType(TEST_ROOT), 'static');
    });

    it('should return static when router/ is empty', () => {
      scaffold(['router']);
      assert.strictEqual(detectRouterType(TEST_ROOT), 'static');
    });

    it('should detect static router (no keywords)', () => {
      scaffold(['router'], {
        'src/router/index.ts': `
import { createRouter, createWebHistory } from 'vue-router';
const routes = [
  { path: '/', component: Home },
  { path: '/about', component: About },
];
export default createRouter({ history: createWebHistory(), routes });
        `,
      });
      assert.strictEqual(detectRouterType(TEST_ROOT), 'static');
    });

    it('should detect dynamic router (addRoute found)', () => {
      scaffold(['router'], {
        'src/router/index.ts': `
import { createRouter } from 'vue-router';
const router = createRouter({ history: createWebHistory(), routes: [] });
router.addRoute({ path: '/dynamic', component: Dynamic });
export default router;
        `,
      });
      assert.strictEqual(detectRouterType(TEST_ROOT), 'dynamic');
    });

    it('should detect mixed router (addRoute + beforeEach)', () => {
      scaffold(['router'], {
        'src/router/index.ts': `
import { createRouter } from 'vue-router';
const router = createRouter({ routes: [] });
router.addRoute({ path: '/admin', component: Admin });
router.beforeEach((to, from, next) => { next(); });
export default router;
        `,
      });
      assert.strictEqual(detectRouterType(TEST_ROOT), 'mixed');
    });

    it('should detect mixed router (addRoute + beforeResolve)', () => {
      scaffold(['router'], {
        'src/router/index.ts': `
const router = createRouter({});
router.addRoute({ path: '/x', component: X });
router.beforeResolve((to) => {});
        `,
      });
      assert.strictEqual(detectRouterType(TEST_ROOT), 'mixed');
    });

    it('should scan nested files in router/', () => {
      scaffold(['router', 'router/modules'], {
        'src/router/modules/admin.ts': `
export const adminRoutes = [
  { path: '/admin', component: Admin },
];
router.addRoute('admin', adminRoutes);
        `,
      });
      assert.strictEqual(detectRouterType(TEST_ROOT), 'dynamic');
    });
  });

  // ── R5: detectPackageManager ──────────────────────────────────────────────

  describe('detectPackageManager()', () => {
    it('should detect pnpm from pnpm-lock.yaml', () => {
      scaffold([], { 'pnpm-lock.yaml': 'lockfileVersion: 6' });
      const result = detectPackageManager(TEST_ROOT);
      assert.strictEqual(result.packageManager, 'pnpm');
    });

    it('should detect npm from package-lock.json', () => {
      scaffold([], { 'package-lock.json': '{}' });
      const result = detectPackageManager(TEST_ROOT);
      assert.strictEqual(result.packageManager, 'npm');
    });

    it('should detect yarn from yarn.lock', () => {
      scaffold([], { 'yarn.lock': '' });
      const result = detectPackageManager(TEST_ROOT);
      assert.strictEqual(result.packageManager, 'yarn');
    });

    it('should return unknown when no lock file found', () => {
      scaffold([]);
      const result = detectPackageManager(TEST_ROOT);
      assert.strictEqual(result.packageManager, 'unknown');
    });

    it('should read core dependencies from package.json', () => {
      scaffold([], {
        'package.json': JSON.stringify({
          dependencies: {
            vue: '^3.4.0',
            'vue-router': '^4.3.0',
            pinia: '^2.1.0',
          },
        }),
      });
      const result = detectPackageManager(TEST_ROOT);
      assert.deepStrictEqual(result.dependencies, {
        vue: '^3.4.0',
        'vue-router': '^4.3.0',
        pinia: '^2.1.0',
      });
    });

    it('should read dependencies from devDependencies too', () => {
      scaffold([], {
        'package.json': JSON.stringify({
          devDependencies: {
            vue: '^3.5.0',
          },
        }),
      });
      const result = detectPackageManager(TEST_ROOT);
      assert.strictEqual(result.dependencies.vue, '^3.5.0');
    });

    it('should handle missing dependencies in package.json', () => {
      scaffold([], { 'package.json': JSON.stringify({ name: 'test' }) });
      const result = detectPackageManager(TEST_ROOT);
      assert.deepStrictEqual(result.dependencies, {});
    });

    it('should prefer pnpm-lock.yaml over package-lock.json', () => {
      scaffold([], {
        'pnpm-lock.yaml': '',
        'package-lock.json': '{}',
      });
      const result = detectPackageManager(TEST_ROOT);
      assert.strictEqual(result.packageManager, 'pnpm');
    });
  });

  // ── R6: analyze() integration ────────────────────────────────────────────

  describe('analyze()', () => {
    it('should write full state to state.json and return it', async () => {
      scaffold(
        ['api', 'types', 'composables', 'views', 'components', 'router', 'stores'],
        {
          'package.json': JSON.stringify({
            dependencies: {
              vue: '^3.4.0',
              'vue-router': '^4.3.0',
              pinia: '^2.1.0',
              'element-plus': '^2.7.0',
            },
          }),
          'tsconfig.json': JSON.stringify({
            compilerOptions: { paths: { '@/*': ['./src/*'] } },
          }),
          'pnpm-lock.yaml': '',
          'src/router/index.ts': `
import { createRouter } from 'vue-router';
export default createRouter({ routes: [] });
          `,
        },
      );

      const result = await analyze(TEST_ROOT);

      // Verify returned object structure
      assert.strictEqual(result.projectRoot, TEST_ROOT);
      assert.ok(Array.isArray(result.detectedDirs));
      assert.ok(Array.isArray(result.allSrcDirs));
      assert.ok(result.detectedDirs.includes('api'));
      assert.ok(result.detectedDirs.includes('types'));
      assert.ok(result.detectedDirs.includes('composables'));
      assert.ok(result.detectedDirs.includes('stores'));
      assert.ok(!result.detectedDirs.includes('views'));
      assert.deepStrictEqual(result.uiFramework, { name: 'element-plus', version: '^2.7.0' });
      assert.strictEqual(result.aliasPattern, '@/');
      assert.strictEqual(result.routerType, 'static');
      assert.strictEqual(result.packageManager, 'pnpm');
      assert.deepStrictEqual(result.dependencies, {
        vue: '^3.4.0',
        'vue-router': '^4.3.0',
        pinia: '^2.1.0',
      });

      // Verify state.json was written
      const statePath = getStatePath(TEST_ROOT);
      const written = readState(TEST_ROOT);
      assert.deepStrictEqual(written, result);
    });

    it('should handle empty project (no src/, no package.json)', async () => {
      scaffold([]);

      const result = await analyze(TEST_ROOT);

      assert.strictEqual(result.projectRoot, TEST_ROOT);
      assert.deepStrictEqual(result.detectedDirs, []);
      assert.deepStrictEqual(result.allSrcDirs, []);
      assert.strictEqual(result.uiFramework, null);
      assert.strictEqual(result.aliasPattern, '@/');
      assert.strictEqual(result.routerType, 'static');
      assert.strictEqual(result.packageManager, 'unknown');
      assert.deepStrictEqual(result.dependencies, {});
    });

    it('should handle project with dynamic router', async () => {
      scaffold(['router'], {
        'src/router/index.ts': `
const router = createRouter({});
router.addRoute({ path: '/admin', component: Admin });
router.beforeEach((to, from) => {});
        `,
      });

      const result = await analyze(TEST_ROOT);
      assert.strictEqual(result.routerType, 'mixed');
    });

    it('should resolve relative projectRoot to absolute', async () => {
      scaffold([]);

      const result = await analyze(TEST_ROOT);
      assert.ok(result.projectRoot.startsWith('/') || /^[A-Z]:\\/i.test(result.projectRoot));
    });
  });
});
