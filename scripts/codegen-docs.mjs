import path from 'node:path';
import {
  CONTRACTS,
  CONTRACTS_DIR,
  GENERATED_DIR,
  ensureDir,
  localBin,
  run,
} from './lib.mjs';

const outDir = path.join(GENERATED_DIR, 'docs');
ensureDir(outDir);

console.log('==> Building human-readable HTML API previews into generated/docs/...');
for (const name of CONTRACTS) {
  const src = path.join(CONTRACTS_DIR, `${name}.openapi.yaml`);
  const dst = path.join(outDir, `${name}.html`);
  run(localBin('redocly'), ['build-docs', src, '--output', dst]);
}
console.log('HTML API docs built cleanly!');
