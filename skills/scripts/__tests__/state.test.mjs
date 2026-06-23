import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert';
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { getStatePath, readState, writeState, updateState } from '../lib/state.mjs';

// Use a temp directory for all tests
const TEST_ROOT = join(process.cwd(), '.tmp-test-state');

describe('state.mjs', () => {
  beforeEach(() => {
    // Clean up and create test root
    if (existsSync(TEST_ROOT)) {
      rmSync(TEST_ROOT, { recursive: true, force: true });
    }
    mkdirSync(TEST_ROOT, { recursive: true });
  });

  afterEach(() => {
    // Clean up test root
    if (existsSync(TEST_ROOT)) {
      rmSync(TEST_ROOT, { recursive: true, force: true });
    }
  });

  describe('getStatePath()', () => {
    it('should return a string path', () => {
      const result = getStatePath(TEST_ROOT);
      assert.strictEqual(typeof result, 'string');
      assert.ok(result.endsWith('state.json'));
    });

    it('should contain "coresmith" in the path', () => {
      const result = getStatePath(TEST_ROOT);
      assert.ok(result.includes('coresmith'), `Path "${result}" should contain "coresmith"`);
    });

    it('should return consistent path for same root', () => {
      const path1 = getStatePath(TEST_ROOT);
      const path2 = getStatePath(TEST_ROOT);
      assert.strictEqual(path1, path2);
    });

    it('on Windows should use project .coresmith dir', () => {
      const result = getStatePath(TEST_ROOT);
      if (process.platform === 'win32') {
        assert.ok(result.includes('.coresmith'), `Windows path "${result}" should include .coresmith`);
        assert.ok(result.startsWith(TEST_ROOT));
      }
    });
  });

  describe('readState()', () => {
    it('should return empty object when no state file exists', () => {
      const result = readState(TEST_ROOT);
      assert.deepStrictEqual(result, {});
    });

    it('should read and parse existing state file', () => {
      const statePath = getStatePath(TEST_ROOT);
      const dir = join(statePath, '..');
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
      }
      const expected = { projectRoot: TEST_ROOT, detectedDirs: ['api', 'types'] };
      writeFileSync(statePath, JSON.stringify(expected), 'utf-8');

      const result = readState(TEST_ROOT);
      assert.deepStrictEqual(result, expected);
    });

    it('should return empty object for invalid JSON', () => {
      const statePath = getStatePath(TEST_ROOT);
      const dir = join(statePath, '..');
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
      }
      writeFileSync(statePath, 'not-json{{', 'utf-8');

      const result = readState(TEST_ROOT);
      assert.deepStrictEqual(result, {});
    });
  });

  describe('writeState()', () => {
    it('should write state to disk', () => {
      const state = { projectRoot: TEST_ROOT, uiFramework: { name: 'element-plus' } };
      writeState(TEST_ROOT, state);

      const statePath = getStatePath(TEST_ROOT);
      const content = JSON.parse(readFileSync(statePath, 'utf-8'));
      assert.deepStrictEqual(content, state);
    });

    it('should create directories as needed', () => {
      const statePath = getStatePath(TEST_ROOT);
      const dir = join(statePath, '..');
      // Remove directory first
      if (existsSync(dir)) {
        rmSync(dir, { recursive: true, force: true });
      }

      writeState(TEST_ROOT, { hello: 'world' });
      assert.ok(existsSync(statePath));
    });

    it('should write pretty-printed JSON', () => {
      writeState(TEST_ROOT, { a: 1 });

      const statePath = getStatePath(TEST_ROOT);
      const raw = readFileSync(statePath, 'utf-8');
      // Pretty-printed JSON should contain newlines
      assert.ok(raw.includes('\n'), 'JSON should be pretty-printed with newlines');
    });
  });

  describe('updateState()', () => {
    it('should merge updates into existing state', () => {
      writeState(TEST_ROOT, { projectRoot: 'test', existing: true });
      updateState(TEST_ROOT, { newKey: 'newValue' });

      const result = readState(TEST_ROOT);
      assert.strictEqual(result.projectRoot, 'test');
      assert.strictEqual(result.existing, true);
      assert.strictEqual(result.newKey, 'newValue');
    });

    it('should overwrite existing keys', () => {
      writeState(TEST_ROOT, { version: 1 });
      updateState(TEST_ROOT, { version: 2 });

      const result = readState(TEST_ROOT);
      assert.strictEqual(result.version, 2);
    });

    it('should handle empty initial state', () => {
      // No state file exists yet
      updateState(TEST_ROOT, { fromScratch: true });

      const result = readState(TEST_ROOT);
      assert.deepStrictEqual(result, { fromScratch: true });
    });
  });
});
