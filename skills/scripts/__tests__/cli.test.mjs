import { describe, it } from 'node:test';
import assert from 'node:assert';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const execFileAsync = promisify(execFile);
const __dirname = dirname(fileURLToPath(import.meta.url));
const CLI_PATH = join(__dirname, '..', 'cli.mjs');

describe('cli.mjs', () => {
  async function runCli(args = []) {
    try {
      const result = await execFileAsync('node', [CLI_PATH, ...args], {
        timeout: 5000,
      });
      return { stdout: result.stdout, stderr: result.stderr, code: 0 };
    } catch (err) {
      return {
        stdout: err.stdout || '',
        stderr: err.stderr || '',
        code: err.code || 1,
      };
    }
  }

  describe('--help', () => {
    it('should print usage and exit 0', async () => {
      const { stdout, code } = await runCli(['--help']);
      assert.strictEqual(code, 0);
      assert.ok(stdout.includes('CoreSmith CLI'), 'Should contain "CoreSmith CLI"');
      assert.ok(stdout.includes('Usage:'), 'Should contain "Usage:"');
      assert.ok(stdout.includes('analyze'), 'Should list "analyze" command');
      assert.ok(stdout.includes('extract'), 'Should list "extract" command');
      assert.ok(stdout.includes('create'), 'Should list "create" command');
    });

    it('-h should work as alias for --help', async () => {
      const { stdout, code } = await runCli(['-h']);
      assert.strictEqual(code, 0);
      assert.ok(stdout.includes('CoreSmith CLI'));
    });
  });

  describe('no arguments', () => {
    it('should print usage and exit 1', async () => {
      const { stdout, code } = await runCli([]);
      assert.ok(stdout.includes('CoreSmith CLI'));
      // No command given should exit with code 1
      assert.strictEqual(code, 1);
    });
  });

  describe('unknown command', () => {
    it('should print usage and exit 1 for unrecognized args', async () => {
      const { stdout, code } = await runCli(['foobar']);
      assert.strictEqual(code, 1);
      assert.ok(stdout.includes('CoreSmith CLI'), `stdout: ${stdout}`);
    });
  });

  describe('create without --name', () => {
    it('should exit with error about missing --name', async () => {
      const { stderr, code } = await runCli(['create']);
      assert.strictEqual(code, 1);
      assert.ok(stderr.includes('--name'), `stderr: ${stderr}`);
    });
  });

  describe('analyze', () => {
    it('should attempt to load analyzer module', async () => {
      // Since analyzer.mjs doesn't exist yet, we expect a module-not-found error
      const { stderr, code } = await runCli(['analyze']);
      assert.strictEqual(code, 1);
      // Should get an error about the missing module
      assert.ok(
        stderr.includes('Error') || stderr.includes('Cannot find'),
        `stderr: ${stderr}`
      );
    });
  });
});
