#!/usr/bin/env node

import { resolve } from 'node:path';
import { getStatePath } from './lib/state.mjs';

const USAGE = `CoreSmith CLI - Vue3 Monorepo Transformer

Usage:
  node cli.mjs analyze  [--state <path>]
  node cli.mjs extract  [--state <path>] [--confirm]
  node cli.mjs create   [--state <path>] --name <app-name>

Commands:
  analyze   Scan project structure and detect configuration
  extract   Extract core package from project
  create    Scaffold a new custom app project`;

/**
 * Parse command-line arguments into a structured object.
 * Handles: subcommand, --state <path>, --confirm, --name <app-name>, --help
 *
 * @param {string[]} argv - process.argv slice (starting from index 2)
 * @returns {{ command: string|null, statePath: string, confirm: boolean, name: string|null, help: boolean }}
 */
function parseArgs(argv) {
  const result = {
    command: null,
    statePath: null,
    confirm: false,
    name: null,
    help: false,
  };

  const commands = ['analyze', 'extract', 'create'];
  let i = 0;

  // First non-flag arg is the subcommand
  while (i < argv.length) {
    const arg = argv[i];

    if (arg === '--help' || arg === '-h') {
      result.help = true;
      i++;
    } else if (arg === '--state' && i + 1 < argv.length) {
      result.statePath = argv[i + 1];
      i += 2;
    } else if (arg === '--confirm') {
      result.confirm = true;
      i++;
    } else if (arg === '--name' && i + 1 < argv.length) {
      result.name = argv[i + 1];
      i += 2;
    } else if (commands.includes(arg) && !result.command) {
      result.command = arg;
      i++;
    } else {
      i++;
    }
  }

  // Default state path
  if (!result.statePath) {
    result.statePath = getStatePath(process.cwd());
  } else {
    result.statePath = resolve(result.statePath);
  }

  return result;
}

/**
 * Main entry point.
 */
async function main() {
  const args = parseArgs(process.argv.slice(2));

  if (args.help || !args.command) {
    console.log(USAGE);
    if (!args.command && !args.help) {
      process.exit(1);
    }
    process.exit(0);
  }

  try {
    switch (args.command) {
      case 'analyze': {
        const { analyze } = await import('./lib/analyzer.mjs');
        await analyze(args.statePath);
        break;
      }
      case 'extract': {
        const { extract } = await import('./lib/extractor.mjs');
        await extract(args.statePath, { confirm: args.confirm });
        break;
      }
      case 'create': {
        if (!args.name) {
          console.error('Error: --name <app-name> is required for the create command');
          console.log(USAGE);
          process.exit(1);
        }
        const { create } = await import('./lib/creator.mjs');
        await create(args.statePath, { name: args.name });
        break;
      }
      default: {
        console.error(`Error: Unknown command '${args.command}'`);
        console.log(USAGE);
        process.exit(1);
      }
    }
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }
}

main();
