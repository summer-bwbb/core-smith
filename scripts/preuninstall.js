#!/usr/bin/env node

/**
 * preuninstall.js -- core-smith-skill
 *
 * Reverse of postinstall: removes skills, commands, and hooks
 * from each detected assistant's config dir.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');

const HOME = os.homedir();

const pkg = require('../package.json');

// ----- Per-platform commands (to remove) -----
const COMMANDS_MAP = {
  'Claude Code': path.join(HOME, '.claude', 'commands'),
  'Cursor':      path.join(HOME, '.cursor', 'commands'),
  'Codex':       path.join(HOME, '.codex', 'commands'),
};

// ----- Skill directories to remove per assistant -----
const ASSISTANTS = [
  {
    name: 'Claude Code',
    skillsDir:   path.join(HOME, '.claude', 'skills'),
    commandsDir: path.join(HOME, '.claude', 'commands'),
    hooksDir:    path.join(HOME, '.claude', 'hooks'),
  },
  {
    name: 'Cursor',
    skillsDir:   path.join(HOME, '.cursor', 'skills'),
    commandsDir: path.join(HOME, '.cursor', 'commands'),
    hooksDir:    path.join(HOME, '.cursor', 'hooks'),
  },
  {
    name: 'Codex',
    skillsDir:   path.join(HOME, '.codex', 'skills'),
    commandsDir: path.join(HOME, '.codex', 'commands'),
    hooksDir:    path.join(HOME, '.codex', 'hooks'),
  },
];

// ----- Functions -----

/**
 * Recursively remove a directory.
 * Does not follow symlinks. Silently skips if not found.
 */
function removeDir(dirPath) {
  if (!fs.existsSync(dirPath)) return;
  try {
    fs.rmSync(dirPath, { recursive: true, force: true });
  } catch (err) {
    console.error(`  Failed to remove ${dirPath}: ${err.message}`);
  }
}

/**
 * Remove only CoreSmith-specific command files from the commands directory.
 * Does not remove the commands directory itself (other tools may share it).
 */
function removeCoreSmithCommands(commandsDir) {
  if (!fs.existsSync(commandsDir)) return;

  // Remove cs/ subdirectory (CoreSmith slash commands)
  const csDir = path.join(commandsDir, 'cs');
  if (fs.existsSync(csDir)) {
    removeDir(csDir);
  }
}

/**
 * Remove CoreSmith hooks file (hooks.json) if it references using-coresmith.
 */
function removeHooks(hooksDir) {
  const hooksFile = path.join(hooksDir, 'hooks.json');
  if (!fs.existsSync(hooksFile)) return;

  try {
    const content = fs.readFileSync(hooksFile, 'utf-8');
    if (content.includes('using-coresmith')) {
      fs.unlinkSync(hooksFile);
    }
  } catch {
    // Ignore read errors
  }
}

// ----- Skill directories installed by postinstall -----
const CORESMITH_SKILL_DIRS = [
  'cs-scan',
  'cs-confirm',
  'cs-extract',
  'cs-create',
  'cs-help',
  'using-coresmith',
  'scripts',
];

// ----- Main -----

console.log(`\ncore-smith-skill v${pkg.version} preuninstall\n`);

let removedCount = 0;

for (const assistant of ASSISTANTS) {
  const configParent = path.dirname(assistant.skillsDir);
  if (!fs.existsSync(configParent)) {
    continue;
  }

  process.stdout.write(`[${assistant.name}] `);
  console.log('cleaning up');

  // 1. Remove CoreSmith skill directories
  for (const skillName of CORESMITH_SKILL_DIRS) {
    const skillPath = path.join(assistant.skillsDir, skillName);
    if (fs.existsSync(skillPath)) {
      removeDir(skillPath);
      console.log(`  Removed skill: ${skillName}`);
    }
  }

  // 2. Remove CoreSmith commands
  removeCoreSmithCommands(assistant.commandsDir);
  console.log(`  Cleaned commands`);

  // 3. Remove hooks (if they reference CoreSmith)
  removeHooks(assistant.hooksDir);
  console.log(`  Cleaned hooks`);

  removedCount++;
}

console.log(`\nDone: ${removedCount} assistant(s) cleaned.\n`);
