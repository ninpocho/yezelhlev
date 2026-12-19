import fs from 'node:fs';
import path from 'node:path';
import {
  GENERATED_DIR,
  ensureDir,
  listFilesRecursive,
  localBin,
  run,
} from './lib.mjs';

const docsDir = path.join(GENERATED_DIR, 'docs');
const openapiDir = path.join(docsDir, 'openapi');
ensureDir(docsDir);

const yamlFiles = listFilesRecursive(openapiDir, '.openapi.yaml');
const fallbackYaml = yamlFiles.length > 0 ? yamlFiles : listFilesRecursive(openapiDir, '.yaml');

if (fallbackYaml.length === 0) {
  throw new Error(`No OpenAPI YAML specs found in ${openapiDir}. Did 'buf generate' run?`);
}

console.log(`==> Building ${fallbackYaml.length} standalone HTML API previews into generated/docs/...`);

// Group or render clean filenames (e.g. yezelhlev/ordo/orgy/v1/mandate.openapi.yaml -> ordo-orgy-v1-mandate.html)
for (const specPath of fallbackYaml) {
  const rel = path.relative(openapiDir, specPath).replace(/\\/g, '/');
  // Strip leading yezelhlev/ prefix and .openapi.yaml / .yaml suffix for concise readable filenames
  const baseName = rel
    .replace(/^yezelhlev\//, '')
    .replace(/\.openapi\.ya?ml$/i, '')
    .replace(/\.ya?ml$/i, '')
    .replace(/\//g, '-');

  // Skip common-only files that declare zero paths/webhooks if Redocly rejects empty paths
  const raw = fs.readFileSync(specPath, 'utf8');
  if (!/\npaths:\s*\n\s+\S/.test(raw)) {
    continue;
  }

  const outHtml = path.join(docsDir, `${baseName}.html`);
  run(localBin('redocly'), ['build-docs', specPath, '--output', outHtml]);
}

console.log('HTML API previews built cleanly in generated/docs/!');
