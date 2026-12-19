import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PROTO_DIR = path.join(ROOT_DIR, 'proto');
export const GENERATED_DIR = path.join(ROOT_DIR, 'generated');
export const TOOLS_BIN_DIR = path.join(ROOT_DIR, '.tools', 'bin');

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

export function cleanDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}

export function listFilesRecursive(dir, suffix = '') {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(full, suffix));
    } else if (!suffix || entry.name.endsWith(suffix)) {
      results.push(full);
    }
  }
  return results.sort();
}

export function localBin(name) {
  const ext = process.platform === 'win32' ? '.cmd' : '';
  return path.join(ROOT_DIR, 'node_modules', '.bin', `${name}${ext}`);
}

export function venvBinDir() {
  return process.platform === 'win32'
    ? path.join(ROOT_DIR, '.venv', 'Scripts')
    : path.join(ROOT_DIR, '.venv', 'bin');
}

export function cargoBinDir() {
  const cargoHome = process.env.CARGO_HOME || path.join(os.homedir(), '.cargo');
  return path.join(cargoHome, 'bin');
}

export function findPythonBin() {
  const candidates = process.platform === 'win32'
    ? [path.join(ROOT_DIR, '.venv', 'Scripts', 'python.exe'), 'python']
    : [path.join(ROOT_DIR, '.venv', 'bin', 'python'), 'python3', 'python'];
  for (const c of candidates) {
    if (c.includes(path.sep) && !fs.existsSync(c)) continue;
    const res = spawnSync(c, ['--version'], { stdio: 'pipe' });
    if (res.status === 0) return c;
  }
  throw new Error('Python executable not found. Create .venv or ensure python is in PATH.');
}

export function buildToolEnv(extraEnv = {}) {
  const pathKey = Object.keys(process.env).find((k) => k.toLowerCase() === 'path') || 'PATH';
  const extraPaths = [
    path.join(ROOT_DIR, 'node_modules', '.bin'),
    venvBinDir(),
    cargoBinDir(),
    TOOLS_BIN_DIR,
  ];
  return {
    ...process.env,
    ...extraEnv,
    [pathKey]: [...extraPaths, process.env[pathKey] || ''].filter(Boolean).join(path.delimiter),
  };
}

function prepareSpawn(cmd, args) {
  if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(cmd)) {
    const quotedCmd = cmd.includes(' ') ? `"${cmd}"` : cmd;
    const quotedArgs = args.map((a) => (/[\s"&|<>^]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a));
    return {
      file: process.env.ComSpec || 'cmd.exe',
      args: ['/d', '/s', '/c', `${quotedCmd} ${quotedArgs.join(' ')}`.trim()],
      windowsVerbatimArguments: true,
    };
  }
  return { file: cmd, args, windowsVerbatimArguments: false };
}

export function run(cmd, args, options = {}) {
  const sp = prepareSpawn(cmd, args);
  const res = spawnSync(sp.file, sp.args, {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    windowsVerbatimArguments: sp.windowsVerbatimArguments,
    env: buildToolEnv(options.env),
    ...options,
  });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`Command failed (${res.status}): ${cmd} ${args.join(' ')}`);
  }
  return res;
}

export function runCapture(cmd, args, options = {}) {
  const sp = prepareSpawn(cmd, args);
  const res = spawnSync(sp.file, sp.args, {
    cwd: ROOT_DIR,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsVerbatimArguments: sp.windowsVerbatimArguments,
    env: buildToolEnv(options.env),
    ...options,
  });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(
      `Command failed (${res.status}): ${cmd} ${args.join(' ')}\n${res.stderr || res.stdout || ''}`,
    );
  }
  return res.stdout;
}
