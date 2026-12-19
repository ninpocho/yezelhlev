import fs from 'node:fs';
import path from 'node:path';
import { GENERATED_DIR, ROOT_DIR, cleanDir, ensureDir } from './lib.mjs';

const outDir = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(GENERATED_DIR, 'sdk-tree');

const tag = process.env.YEZELHLEV_VERSION || 'v0.1.0-local';

console.log(`==> Assembling unified multi-language SDK branch tree at ${outDir}...`);
cleanDir(outDir);

// 1. Rust crate at root (Cargo.toml + src/) for zero-config Cargo git dependency resolution
fs.cpSync(path.join(GENERATED_DIR, 'rust', 'Cargo.toml'), path.join(outDir, 'Cargo.toml'));
fs.cpSync(path.join(GENERATED_DIR, 'rust', 'src'), path.join(outDir, 'src'), { recursive: true });

// 2. Python package under python/ (pyproject.toml + yezelhlev/)
const pyDst = path.join(outDir, 'python');
ensureDir(pyDst);
fs.cpSync(path.join(GENERATED_DIR, 'python', 'pyproject.toml'), path.join(pyDst, 'pyproject.toml'));
fs.cpSync(path.join(GENERATED_DIR, 'python', 'yezelhlev'), path.join(pyDst, 'yezelhlev'), {
  recursive: true,
  filter: (src) => !src.includes('__pycache__') && !src.endsWith('.pyc'),
});

// 3. TypeScript precompiled ESM package under ts/ (package.json + dist/)
const tsDst = path.join(outDir, 'ts');
ensureDir(tsDst);
fs.cpSync(path.join(GENERATED_DIR, 'ts', 'package.json'), path.join(tsDst, 'package.json'));
fs.cpSync(path.join(GENERATED_DIR, 'ts', 'dist'), path.join(tsDst, 'dist'), { recursive: true });

// 4. Generated README documenting consumption for this exact SDK tag
fs.writeFileSync(
  path.join(outDir, 'README.md'),
  `# yezelhlev Prebuilt SDKs (${tag})

> **Auto-generated artifact branch (\`sdk\`). Do not edit manually.**  
> Source of truth: \`proto/\` on \`master\` at tag \`${tag}\`.

## Downstream Installation

### Rust (\`ordo\`, \`orgy\`)
\`\`\`toml
[dependencies]
yezelhlev = { git = "https://github.com/ninpocho/yezelhlev.git", tag = "sdk/${tag}" }
\`\`\`

### Python (\`dantalian\`)
\`\`\`toml
dependencies = [
  "yezelhlev @ git+https://github.com/ninpocho/yezelhlev.git@sdk/${tag}#subdirectory=python",
]
\`\`\`

### TypeScript (\`giftia\`, \`amadeus\` via \`pnpm\`)
\`\`\`json
{
  "dependencies": {
    "yezelhlev": "github:ninpocho/yezelhlev#sdk/${tag}&path:ts"
  }
}
\`\`\`
`,
);

console.log('Unified SDK tree assembled cleanly!');
