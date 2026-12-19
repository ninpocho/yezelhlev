import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { TOOLS_BIN_DIR, ensureDir, run } from './lib.mjs';

const VERSIONS = {
  buffa: '0.9.2',
  connectRust: '0.10.0',
  connectOpenapi: '0.31.0',
};

const STAMP_FILE = path.join(TOOLS_BIN_DIR, '.versions.json');

function detectPlatform() {
  const plat = process.platform;
  const arch = process.arch;

  let rustOs;
  let goOs;
  if (plat === 'win32') {
    rustOs = 'windows';
    goOs = 'windows';
  } else if (plat === 'linux') {
    rustOs = 'linux';
    goOs = 'linux';
  } else if (plat === 'darwin') {
    rustOs = 'darwin';
    goOs = 'darwin';
  } else {
    throw new Error(`Unsupported OS platform: ${plat}`);
  }

  let rustArch;
  let goArch;
  if (arch === 'x64') {
    rustArch = 'x86_64';
    goArch = 'amd64';
  } else if (arch === 'arm64') {
    rustArch = 'aarch64';
    goArch = 'arm64';
  } else {
    throw new Error(`Unsupported CPU architecture: ${arch}`);
  }

  const exe = plat === 'win32' ? '.exe' : '';
  return { rustOs, rustArch, goOs, goArch, exe };
}

function fetchBuffer(url) {
  const curlBin = process.platform === 'win32' ? 'curl.exe' : 'curl';
  const tmpFile = path.join(
    TOOLS_BIN_DIR,
    `_dl_${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2)}.tmp`,
  );
  try {
    run(curlBin, ['-fsSL', '--retry', '3', '--connect-timeout', '15', '-o', tmpFile, url]);
    return fs.readFileSync(tmpFile);
  } finally {
    fs.rmSync(tmpFile, { force: true });
  }
}

async function fetchChecksums(url) {
  const buf = await fetchBuffer(url);
  const map = new Map();
  for (const line of buf.toString('utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(/\s+/);
    if (parts.length >= 2) {
      const hash = parts[0].toLowerCase();
      const file = parts[1].replace(/^\*/, '');
      map.set(file, hash);
    }
  }
  return map;
}

function verifySha256(buffer, expectedHex, label) {
  if (!expectedHex) {
    throw new Error(`Missing expected SHA-256 entry for ${label}`);
  }
  const actual = crypto.createHash('sha256').update(buffer).digest('hex').toLowerCase();
  if (actual !== expectedHex.toLowerCase()) {
    throw new Error(`SHA-256 mismatch for ${label}: expected ${expectedHex}, got ${actual}`);
  }
}

function isUpToDate(exe) {
  if (!fs.existsSync(STAMP_FILE)) return false;
  try {
    const stamp = JSON.parse(fs.readFileSync(STAMP_FILE, 'utf8'));
    if (JSON.stringify(stamp) !== JSON.stringify(VERSIONS)) return false;
  } catch {
    return false;
  }
  const required = [
    `protoc-gen-buffa${exe}`,
    `protoc-gen-buffa-packaging${exe}`,
    `protoc-gen-connect-rust${exe}`,
    `protoc-gen-connect-openapi${exe}`,
  ];
  return required.every((name) => fs.existsSync(path.join(TOOLS_BIN_DIR, name)));
}

async function main() {
  const { rustOs, rustArch, goOs, goArch, exe } = detectPlatform();
  ensureDir(TOOLS_BIN_DIR);

  if (isUpToDate(exe)) {
    return;
  }

  console.log('==> Provisioning pinned local Protobuf compiler plugins into .tools/bin/...');

  // 1. anthropics/buffa (protoc-gen-buffa + protoc-gen-buffa-packaging)
  const buffaBase = `https://github.com/anthropics/buffa/releases/download/v${VERSIONS.buffa}`;
  const buffaSums = await fetchChecksums(`${buffaBase}/checksums-sha256.txt`);
  for (const binName of ['protoc-gen-buffa', 'protoc-gen-buffa-packaging']) {
    const asset = `${binName}-v${VERSIONS.buffa}-${rustOs}-${rustArch}${exe}`;
    console.log(`  Downloading ${asset}...`);
    const buf = await fetchBuffer(`${buffaBase}/${asset}`);
    verifySha256(buf, buffaSums.get(asset), asset);
    const dst = path.join(TOOLS_BIN_DIR, `${binName}${exe}`);
    fs.writeFileSync(dst, buf);
    if (exe === '') fs.chmodSync(dst, 0o755);
  }

  // 2. connectrpc/connect-rust (protoc-gen-connect-rust)
  const crBase = `https://github.com/connectrpc/connect-rust/releases/download/v${VERSIONS.connectRust}`;
  const crSums = await fetchChecksums(`${crBase}/checksums-sha256.txt`);
  {
    const asset = `protoc-gen-connect-rust-v${VERSIONS.connectRust}-${rustOs}-${rustArch}${exe}`;
    console.log(`  Downloading ${asset}...`);
    const buf = await fetchBuffer(`${crBase}/${asset}`);
    verifySha256(buf, crSums.get(asset), asset);
    const dst = path.join(TOOLS_BIN_DIR, `protoc-gen-connect-rust${exe}`);
    fs.writeFileSync(dst, buf);
    if (exe === '') fs.chmodSync(dst, 0o755);
  }

  // 3. sudorandom/protoc-gen-connect-openapi
  const oaBase = `https://github.com/sudorandom/protoc-gen-connect-openapi/releases/download/v${VERSIONS.connectOpenapi}`;
  const oaSums = await fetchChecksums(`${oaBase}/checksums.txt`);
  {
    const archiveName = `protoc-gen-connect-openapi_${VERSIONS.connectOpenapi}_${goOs}_${goArch}.tar.gz`;
    console.log(`  Downloading ${archiveName}...`);
    const buf = await fetchBuffer(`${oaBase}/${archiveName}`);
    verifySha256(buf, oaSums.get(archiveName), archiveName);

    const tmpArchive = path.join(TOOLS_BIN_DIR, archiveName);
    const tmpExtract = path.join(TOOLS_BIN_DIR, '_extract_oa');
    fs.rmSync(tmpExtract, { recursive: true, force: true });
    ensureDir(tmpExtract);
    fs.writeFileSync(tmpArchive, buf);

    run('tar', ['-xzf', tmpArchive, '-C', tmpExtract]);
    const extractedBin = path.join(tmpExtract, `protoc-gen-connect-openapi${exe}`);
    const dst = path.join(TOOLS_BIN_DIR, `protoc-gen-connect-openapi${exe}`);
    fs.copyFileSync(extractedBin, dst);
    if (exe === '') fs.chmodSync(dst, 0o755);

    fs.rmSync(tmpArchive, { force: true });
    fs.rmSync(tmpExtract, { recursive: true, force: true });
  }

  fs.writeFileSync(STAMP_FILE, JSON.stringify(VERSIONS, null, 2));
  console.log('All local Protobuf compiler plugins installed and SHA-256 verified!');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
