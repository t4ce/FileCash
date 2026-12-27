// Public domain — same license as TempleOS.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Blockchain, claim_cash, mint_cash, split_cash } from '../filecash.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const STATE_PATH = resolve(ROOT, 'cloud', 'blockchain.json');
const FILES_DIR = resolve(ROOT, 'cloud', 'files');

function load_state() {
  const state = JSON.parse(readFileSync(STATE_PATH, 'utf8'));
  Blockchain.Vault = new Set(Array.isArray(state.vault) ? state.vault : []);
  Blockchain.Shredder = new Set(Array.isArray(state.shredder) ? state.shredder : []);
  return state;
}

function save_state() {
  const state = {
    vault: [...Blockchain.Vault].sort(),
    shredder: [...Blockchain.Shredder].sort(),
  };
  writeFileSync(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`);
  return state;
}

function cash_path(name) {
  return resolve(FILES_DIR, name.endsWith('.cash.json') ? name : `${name}.cash.json`);
}

function write_cash(name, cash) {
  mkdirSync(FILES_DIR, { recursive: true });
  const path = cash_path(name);
  writeFileSync(path, `${JSON.stringify(cash, null, 2)}\n`);
  return path;
}

function read_cash(name) {
  return JSON.parse(readFileSync(cash_path(name), 'utf8'));
}

function opt(flag, fallback) {
  const index = process.argv.indexOf(flag);
  if (index === -1 || index + 1 >= process.argv.length) {
    return fallback;
  }
  const value = process.argv[index + 1];
  return value === '' ? fallback : value;
}

function summary(fn, extra = {}) {
  return {
    ok: true,
    function: fn,
    vault_size: Blockchain.Vault.size,
    shredder_size: Blockchain.Shredder.size,
    ...extra,
  };
}

function usage() {
  console.error(
    [
      'Usage:',
      '  node --import ./node_loader.mjs cloud/runner.mjs mint <value> [--name NAME]',
      '  node --import ./node_loader.mjs cloud/runner.mjs split <source> <amount> [--send NAME] [--change NAME]',
      '  node --import ./node_loader.mjs cloud/runner.mjs claim <source> [--name NAME]',
      '  node --import ./node_loader.mjs cloud/runner.mjs state',
    ].join('\n'),
  );
}

const [, , command] = process.argv;

if (command === 'mint') {
  const value = Number(process.argv[3]);
  if (!Number.isInteger(value) || value <= 0) {
    console.error('Mint value must be a positive integer.');
    process.exit(2);
  }

  load_state();
  const cash = mint_cash(value);
  const name = opt('--name', `mint_${value}`);
  const file = write_cash(name, cash);
  save_state();
  console.log(JSON.stringify(summary('mint', { value, file, cash }), null, 2));
} else if (command === 'split') {
  const source = process.argv[3];
  const amount = Number(process.argv[4]);
  if (!source || !Number.isInteger(amount) || amount <= 0) {
    console.error('Source file and a positive integer amount are required.');
    process.exit(2);
  }

  load_state();
  const old_file = read_cash(source);
  const result = split_cash(old_file, amount);
  const send_name = opt('--send', `split_${amount}_send`);
  const send_path = write_cash(send_name, result.send_file);

  let change_path = null;
  if (result.change_file) {
    const change_name = opt('--change', `split_${old_file.value - amount}_change`);
    change_path = write_cash(change_name, result.change_file);
  }

  save_state();
  console.log(
    JSON.stringify(
      summary('split', {
        source,
        amount,
        send_path,
        change_path,
        send_file: result.send_file,
        change_file: result.change_file,
      }),
      null,
      2,
    ),
  );
} else if (command === 'claim') {
  const source = process.argv[3];
  if (!source) {
    console.error('Source file is required.');
    process.exit(2);
  }

  load_state();
  const old_file = read_cash(source);
  const fresh_file = claim_cash(old_file);
  const name = opt('--name', `claimed_${source.replace(/\.cash\.json$/, '')}`);
  const file = write_cash(name, fresh_file);
  save_state();
  console.log(JSON.stringify(summary('claim', { source, file, cash: fresh_file }), null, 2));
} else if (command === 'state') {
  console.log(JSON.stringify(load_state(), null, 2));
} else {
  usage();
  process.exit(2);
}
