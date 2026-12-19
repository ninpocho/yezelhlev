import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  GENERATED_DIR,
  findPythonBin,
  listFilesRecursive,
  run,
} from './lib.mjs';

// 1. Verify TypeScript SDK runtime loading & Connect service descriptors
console.log('==> 1/3 Verifying compiled TypeScript ESM SDK (generated/ts/dist)...');
const tsIndexUrl = pathToFileURL(path.join(GENERATED_DIR, 'ts', 'dist', 'index.js')).href;
const tsMod = await import(tsIndexUrl);
const requiredTsExports = [
  'RunnerService',
  'MandateLeaseService',
  'SpoolService',
  'InboxService',
  'RadarService',
  'MandateControlService',
  'KnowledgeService',
  'DmChannelService',
  'MandateSchema',
  'CodePublishSpecSchema',
  'required_scope',
];
for (const sym of requiredTsExports) {
  if (!(sym in tsMod)) {
    throw new Error(`Missing expected export '${sym}' in generated/ts/dist/index.js`);
  }
}
console.log(`  OK Loaded TypeScript SDK with all ${requiredTsExports.length} core Connect services & schemas!`);

// 2. Verify Python SDK imports
console.log('==> 2/3 Verifying generated Python ConnectRPC & protobuf-py modules...');
const pyDir = path.join(GENERATED_DIR, 'python');
const pyFiles = listFilesRecursive(path.join(pyDir, 'yezelhlev'), '.py')
  .filter((f) => !f.endsWith('__init__.py'));

if (pyFiles.length === 0) {
  throw new Error('No generated Python modules found under generated/python/yezelhlev/');
}

const pyModuleNames = pyFiles.map((f) =>
  path.relative(pyDir, f).replace(/[/\\]/g, '.').replace(/\.py$/, ''),
);

const pythonBin = findPythonBin();
const pyVerifyScript = `
import sys, importlib
sys.path.insert(0, ${JSON.stringify(pyDir)})
mods = ${JSON.stringify(pyModuleNames)}
for m in mods:
    importlib.import_module(m)
print(f"  OK Imported all {len(mods)} Python modules cleanly!")
`;
run(pythonBin, ['-c', pyVerifyScript]);

// 3. Verify Rust Crate compilation & generated scope-table tests (cargo test)
console.log('==> 3/3 Compiling & testing generated Rust ConnectRPC + Buffa crate (cargo test)...');
const rustDir = path.join(GENERATED_DIR, 'rust');
run('cargo', ['test'], { cwd: rustDir });
console.log('All three target SDKs (TypeScript, Python, Rust) verified cleanly!');
