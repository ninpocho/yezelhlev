import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CONTRACTS_DIR = path.join(ROOT_DIR, 'contracts');
export const SCHEMAS_DIR = path.join(ROOT_DIR, 'schemas');
export const GENERATED_DIR = path.join(ROOT_DIR, 'generated');

export const CONTRACTS = [
  'ordo-orgy',
  'ordo-giftia',
  'dantalian',
  'giftia-amadeus',
];

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

export function listFilesRecursive(dir, suffix) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(full, suffix));
    } else if (entry.name.endsWith(suffix)) {
      results.push(full);
    }
  }
  return results.sort();
}

export function localBin(name) {
  const ext = process.platform === 'win32' ? '.cmd' : '';
  return path.join(ROOT_DIR, 'node_modules', '.bin', `${name}${ext}`);
}

export function findPythonBin() {
  const candidates = process.platform === 'win32'
    ? [
        path.join(ROOT_DIR, '.venv', 'Scripts', 'python.exe'),
        'python',
      ]
    : [
        path.join(ROOT_DIR, '.venv', 'bin', 'python'),
        'python3',
        'python',
      ];
  for (const c of candidates) {
    if (c.includes(path.sep) && !fs.existsSync(c)) continue;
    const res = spawnSync(c, ['--version'], { stdio: 'pipe' });
    if (res.status === 0) return c;
  }
  throw new Error('Python executable not found. Create .venv or ensure python is in PATH.');
}

export function run(cmd, args, options = {}) {
  const isWinCmd = process.platform === 'win32' && /\.(cmd|bat)$/i.test(cmd);
  const res = spawnSync(cmd, args, {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    shell: isWinCmd,
    ...options,
  });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`Command failed (${res.status}): ${cmd} ${args.join(' ')}`);
  }
}
