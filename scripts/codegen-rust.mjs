import fs from 'node:fs';
import path from 'node:path';
import {
  CONTRACTS,
  GENERATED_DIR,
  ensureDir,
  localBin,
  run,
} from './lib.mjs';

const rustDir = path.join(GENERATED_DIR, 'rust');
const srcDir = path.join(rustDir, 'src');
ensureDir(srcDir);

console.log('==> Generating Rust serde structs into generated/rust/src/...');

const modDecls = [];
for (const name of CONTRACTS) {
  const modName = name.replace(/-/g, '_');
  const bundledPath = path.join(GENERATED_DIR, 'bundled', `${name}.openapi.json`);
  const bundled = JSON.parse(fs.readFileSync(bundledPath, 'utf8'));

  // Build a standalone JSON Schema document combining all components.schemas
  const componentsSchemas = bundled.components?.schemas ?? {};
  const wrapperSchema = {
    $schema: 'http://json-schema.org/draft-07/schema#',
    title: `${modName}_contract`,
    type: 'object',
    properties: Object.fromEntries(
      Object.keys(componentsSchemas).map((k) => [k, { $ref: `#/definitions/${k}` }]),
    ),
    definitions: rewriteRefs(componentsSchemas),
  };

  const tempSchemaPath = path.join(GENERATED_DIR, 'bundled', `${name}.quicktype.schema.json`);
  fs.writeFileSync(tempSchemaPath, JSON.stringify(wrapperSchema, null, 2));

  const outFile = path.join(srcDir, `${modName}.rs`);
  const relSchema = path.relative(process.cwd(), tempSchemaPath).replace(/\\/g, '/');
  run(localBin('quicktype'), [
    '--src-lang',
    'schema',
    '--lang',
    'rust',
    '--derive-debug',
    '--derive-clone',
    '--derive-partial-eq',
    '--visibility',
    'public',
    '-o',
    outFile,
    relSchema,
  ]);
  modDecls.push(`pub mod ${modName};`);
}

function rewriteRefs(node) {
  if (Array.isArray(node)) return node.map(rewriteRefs);
  if (node && typeof node === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      if (k === '$id' || k === '$schema') {
        continue;
      } else if (k === '$ref' && typeof v === 'string') {
        out[k] = v.replace('#/components/schemas/', '#/definitions/');
      } else if (k === 'const') {
        out.enum = [v];
      } else if (k === 'type' && Array.isArray(v)) {
        out[k] = v;
      } else {
        out[k] = rewriteRefs(v);
      }
    }
    return out;
  }
  return node;
}

fs.writeFileSync(
  path.join(srcDir, 'lib.rs'),
  `#![allow(dead_code, clippy::all)]\n\n${modDecls.join('\n')}\n`,
);

fs.writeFileSync(
  path.join(rustDir, 'Cargo.toml'),
  `[package]
name = "yezelhlev-generated"
version = "0.1.0"
edition = "2021"

[dependencies]
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"
`,
);

console.log('==> Compiling generated Rust crate (cargo check)...');
run('cargo', ['check'], { cwd: rustDir });
console.log('Rust generation & cargo check passed!');
