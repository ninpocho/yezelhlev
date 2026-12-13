import fs from 'node:fs';
import path from 'node:path';
import {
  CONTRACTS,
  CONTRACTS_DIR,
  GENERATED_DIR,
  ensureDir,
  localBin,
  run,
} from './lib.mjs';

const outDir = path.join(GENERATED_DIR, 'bundled');
ensureDir(outDir);

function toPascalCase(key) {
  return key
    .replace(/\.schema$/i, '')
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join('');
}

function normalizeBundledSpec(filePath) {
  const doc = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const schemas = doc.components?.schemas;
  if (!schemas) return;

  const renameMap = new Map();
  for (const key of Object.keys(schemas)) {
    if (key.includes('.') || key.includes('-')) {
      renameMap.set(key, toPascalCase(key));
    }
  }
  if (renameMap.size === 0) return;

  const newSchemas = {};
  for (const [k, v] of Object.entries(schemas)) {
    newSchemas[renameMap.get(k) ?? k] = v;
  }
  doc.components.schemas = newSchemas;

  const rewrite = (node) => {
    if (Array.isArray(node)) return node.map(rewrite);
    if (node && typeof node === 'object') {
      const out = {};
      for (const [k, v] of Object.entries(node)) {
        if (k === '$ref' && typeof v === 'string' && v.startsWith('#/components/schemas/')) {
          const oldName = v.slice('#/components/schemas/'.length);
          out[k] = `#/components/schemas/${renameMap.get(oldName) ?? oldName}`;
        } else {
          out[k] = rewrite(v);
        }
      }
      return out;
    }
    return node;
  };

  fs.writeFileSync(filePath, JSON.stringify(rewrite(doc), null, 2));
}

console.log('==> Bundling OpenAPI 3.1 specs into generated/bundled/...');
for (const name of CONTRACTS) {
  const src = path.join(CONTRACTS_DIR, `${name}.openapi.yaml`);
  const dst = path.join(outDir, `${name}.openapi.json`);
  run(localBin('redocly'), ['bundle', src, '--output', dst, '--ext', 'json']);
  normalizeBundledSpec(dst);
}
console.log('Bundling and schema name normalization complete.');
