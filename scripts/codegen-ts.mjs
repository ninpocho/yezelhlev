import fs from 'node:fs';
import path from 'node:path';
import {
  CONTRACTS,
  GENERATED_DIR,
  ensureDir,
  localBin,
  run,
} from './lib.mjs';

const outDir = path.join(GENERATED_DIR, 'ts');
ensureDir(outDir);

console.log('==> Generating TypeScript types into generated/ts/...');
const generatedFiles = [];
for (const name of CONTRACTS) {
  const src = path.join(GENERATED_DIR, 'bundled', `${name}.openapi.json`);
  const dst = path.join(outDir, `${name}.d.ts`);
  run(localBin('openapi-typescript'), [src, '--output', dst]);
  generatedFiles.push(dst);
}

// Type-check generated declaration files with tsc
const tsconfigPath = path.join(outDir, 'tsconfig.json');
fs.writeFileSync(
  tsconfigPath,
  JSON.stringify(
    {
      compilerOptions: {
        target: 'ES2022',
        module: 'NodeNext',
        moduleResolution: 'NodeNext',
        strict: true,
        noEmit: true,
        skipLibCheck: false,
      },
      include: ['*.d.ts'],
    },
    null,
    2,
  ),
);

console.log('==> Type-checking generated TypeScript definitions (tsc --noEmit)...');
run(localBin('tsc'), ['-p', tsconfigPath]);
console.log('TypeScript generation & verification passed!');
