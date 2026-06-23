import { readFileSync, writeFileSync, mkdirSync, existsSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';

const STATE_FILE = 'state.json';
const STATE_DIR_LINUX = '/tmp/coresmith';
const STATE_DIR_FALLBACK = '.coresmith';

/**
 * Get the path to the state.json file.
 * Uses /tmp/coresmith/ on Linux/Mac; falls back to <projectRoot>/.coresmith/
 * on Windows or if /tmp is not writable.
 *
 * @param {string} projectRoot - Absolute path to the project root
 * @returns {string} Absolute path to state.json
 */
export function getStatePath(projectRoot) {
  const fallbackPath = join(projectRoot, STATE_DIR_FALLBACK, STATE_FILE);

  // On Windows, always use the fallback
  if (process.platform === 'win32') {
    return fallbackPath;
  }

  // On Linux/Mac, try /tmp/coresmith first
  try {
    const tmpPath = join(STATE_DIR_LINUX, STATE_FILE);
    // Ensure the directory exists for the write test
    if (!existsSync(STATE_DIR_LINUX)) {
      mkdirSync(STATE_DIR_LINUX, { recursive: true });
    }
    // Test write access
    writeFileSync(join(STATE_DIR_LINUX, '.write-test'), 'test');
    // Clean up test file
    unlinkSync(join(STATE_DIR_LINUX, '.write-test'));
    return tmpPath;
  } catch {
    // /tmp not writable, use fallback
    return fallbackPath;
  }
}

/**
 * Read and parse state.json. Returns empty object if file doesn't exist.
 *
 * @param {string} projectRoot - Absolute path to the project root
 * @returns {object} Parsed state object, or {} if not found
 */
export function readState(projectRoot) {
  const statePath = getStatePath(projectRoot);
  try {
    const content = readFileSync(statePath, 'utf-8');
    return JSON.parse(content);
  } catch {
    return {};
  }
}

/**
 * Write state object to state.json with pretty formatting.
 *
 * @param {string} projectRoot - Absolute path to the project root
 * @param {object} state - State object to write
 */
export function writeState(projectRoot, state) {
  const statePath = getStatePath(projectRoot);
  const dir = dirname(statePath);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  writeFileSync(statePath, JSON.stringify(state, null, 2), 'utf-8');
}

/**
 * Merge updates into the existing state and write it back.
 *
 * @param {string} projectRoot - Absolute path to the project root
 * @param {object} updates - Key-value pairs to merge into existing state
 */
export function updateState(projectRoot, updates) {
  const current = readState(projectRoot);
  const merged = { ...current, ...updates };
  writeState(projectRoot, merged);
}
