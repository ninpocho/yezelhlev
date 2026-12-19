import fs from 'node:fs';
import path from 'node:path';
import {
  GENERATED_DIR,
  ROOT_DIR,
  cleanDir,
  ensureDir,
  listFilesRecursive,
  localBin,
  run,
  runCapture,
} from './lib.mjs';

const pkgJson = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));
const SDK_VERSION = process.env.YEZELHLEV_VERSION?.replace(/^v/, '') || pkgJson.version || '0.1.0';

console.log('==> Ensuring local Protobuf compiler plugins are provisioned...');
run(process.execPath, [path.join(ROOT_DIR, 'scripts', 'setup-plugins.mjs')]);

console.log('==> Cleaning generated/ output subdirectories (preserving Rust build cache)...');
ensureDir(GENERATED_DIR);
for (const sub of ['ts', 'python', 'docs', 'sdk-tree', path.join('rust', 'src')]) {
  cleanDir(path.join(GENERATED_DIR, sub));
}

console.log('==> Running buf generate (TS, Python, Rust, OpenAPI 3.1)...');
run(localBin('buf'), ['generate']);

// ---------------------------------------------------------------------------
// 1. Package TypeScript SDK (generated/ts/)
// ---------------------------------------------------------------------------
function packageTypeScript() {
  const tsDir = path.join(GENERATED_DIR, 'ts');
  const srcDir = path.join(tsDir, 'src');
  ensureDir(srcDir);

  // Discover all generated *_pb.ts modules under src/yezelhlev/
  const pbFiles = listFilesRecursive(path.join(srcDir, 'yezelhlev'), '_pb.ts');
  const indexLines = [
    '// Auto-generated barrel exports for yezelhlev ConnectRPC & Protobuf-ES v2 SDK.',
    '',
  ];
  for (const file of pbFiles) {
    const rel = './' + path.relative(srcDir, file).replace(/\\/g, '/').replace(/\.ts$/, '.js');
    indexLines.push(`export * from '${rel}';`);
  }
  fs.writeFileSync(path.join(srcDir, 'index.ts'), indexLines.join('\n') + '\n');

  fs.writeFileSync(
    path.join(tsDir, 'tsconfig.json'),
    JSON.stringify(
      {
        compilerOptions: {
          target: 'ES2022',
          module: 'NodeNext',
          moduleResolution: 'NodeNext',
          rootDir: './src',
          outDir: './dist',
          declaration: true,
          declarationMap: true,
          sourceMap: true,
          strict: true,
          skipLibCheck: true,
        },
        include: ['src/**/*.ts'],
      },
      null,
      2,
    ) + '\n',
  );

  fs.writeFileSync(
    path.join(tsDir, 'package.json'),
    JSON.stringify(
      {
        name: 'yezelhlev',
        version: SDK_VERSION,
        description: 'ConnectRPC & Protobuf-ES v2 contracts for the ninpocho ecosystem',
        license: 'MIT',
        type: 'module',
        sideEffects: false,
        main: './dist/index.js',
        types: './dist/index.d.ts',
        exports: {
          '.': {
            types: './dist/index.d.ts',
            default: './dist/index.js',
          },
          './*': {
            types: './dist/yezelhlev/*.d.ts',
            default: './dist/yezelhlev/*.js',
          },
        },
        files: ['dist'],
        dependencies: {
          '@bufbuild/protobuf': '^2.17.0',
          '@bufbuild/protovalidate': '^0.8.0',
          '@connectrpc/connect': '^2.4.0',
        },
      },
      null,
      2,
    ) + '\n',
  );

  console.log('==> Compiling TypeScript SDK (generated/ts/src -> generated/ts/dist)...');
  run(localBin('tsc'), ['-p', path.join(tsDir, 'tsconfig.json')]);
}

// ---------------------------------------------------------------------------
// 2. Package Python SDK (generated/python/)
// ---------------------------------------------------------------------------
function packagePython() {
  const pyDir = path.join(GENERATED_DIR, 'python');
  const rootPkgDir = path.join(pyDir, 'yezelhlev');
  ensureDir(rootPkgDir);

  // Move generated buf/ (protovalidate descriptors) under yezelhlev/_vendor/buf
  // so installing `yezelhlev` never pollutes or collides with top-level `buf` packages.
  const rawBufDir = path.join(pyDir, 'buf');
  if (fs.existsSync(rawBufDir)) {
    const vendorBufDir = path.join(rootPkgDir, '_vendor', 'buf');
    ensureDir(path.dirname(vendorBufDir));
    fs.renameSync(rawBufDir, vendorBufDir);
  }

  // Remove any stray top-level __init__.py above yezelhlev/
  fs.rmSync(path.join(pyDir, '__init__.py'), { force: true });

  // Ensure __init__.py in every package directory under generated/python/yezelhlev
  function ensureInitPy(dir) {
    const initPath = path.join(dir, '__init__.py');
    if (!fs.existsSync(initPath)) {
      fs.writeFileSync(initPath, '');
    }
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name !== '__pycache__') {
        ensureInitPy(path.join(dir, entry.name));
      }
    }
  }
  ensureInitPy(rootPkgDir);

  // PEP 561 typed marker
  fs.writeFileSync(path.join(rootPkgDir, 'py.typed'), '');

  fs.writeFileSync(
    path.join(pyDir, 'pyproject.toml'),
    `[build-system]
requires = ["setuptools>=68.0"]
build-backend = "setuptools.build_meta"

[project]
name = "yezelhlev"
version = "${SDK_VERSION}"
description = "ConnectRPC and Protobuf contracts for the ninpocho ecosystem"
requires-python = ">=3.11"
dependencies = [
  "protobuf-py>=0.7.0",
  "connectrpc>=0.14.0",
]

[project.optional-dependencies]
validate = ["protovalidate>=2.2.0"]

[tool.setuptools.packages.find]
where = ["."]
include = ["yezelhlev*"]

[tool.setuptools.package-data]
yezelhlev = ["py.typed", "**/*.pyi"]
`,
  );
}

// ---------------------------------------------------------------------------
// 3. Package Rust SDK (generated/rust/)
// ---------------------------------------------------------------------------
function extractProcedureScopes() {
  const rawJson = runCapture(localBin('buf'), [
    'build',
    '--exclude-imports',
    '-o',
    '-#format=json',
  ]);
  const descriptorSet = JSON.parse(rawJson);
  const EXTENSION_KEYS = [
    '[yezelhlev.common.v1.required_scope]',
    'yezelhlev.common.v1.required_scope',
  ];
  const entries = [];
  for (const file of descriptorSet.file ?? []) {
    const pkg = file.package ?? '';
    for (const svc of file.service ?? []) {
      const fullService = pkg ? `${pkg}.${svc.name}` : svc.name;
      for (const method of svc.method ?? []) {
        const opts = method.options ?? {};
        let scope;
        for (const k of EXTENSION_KEYS) {
          if (Object.prototype.hasOwnProperty.call(opts, k)) {
            scope = opts[k];
            break;
          }
        }
        if (!scope || scope === 'AUTH_SCOPE_UNSPECIFIED' || scope === 0) {
          throw new Error(
            `Cannot generate Rust scope table: missing required_scope on ${fullService}/${method.name}`,
          );
        }
        entries.push({
          procedure: `/${fullService}/${method.name}`,
          scope: String(scope),
        });
      }
    }
  }
  entries.sort((a, b) => a.procedure.localeCompare(b.procedure));
  return entries;
}

function packageRust() {
  const rustDir = path.join(GENERATED_DIR, 'rust');
  const srcDir = path.join(rustDir, 'src');
  ensureDir(srcDir);

  const scopeEntries = extractProcedureScopes();
  const constRows = scopeEntries
    .map(
      ({ procedure, scope }) =>
        `    (${JSON.stringify(procedure)}, crate::common::v1::AuthScope::${scope}),`,
    )
    .join('\n');
  const matchArms = scopeEntries
    .map(
      ({ procedure, scope }) =>
        `        ${JSON.stringify(procedure)} => Some(crate::common::v1::AuthScope::${scope}),`,
    )
    .join('\n');

  const scopesRs = `//! Auto-generated fail-closed procedure-to-AuthScope lookup table for ConnectRPC servers.
//! Source of truth: \`option (yezelhlev.common.v1.required_scope)\` across \`proto/\`.

use crate::common::v1::AuthScope;

/// Complete list of \`/package.Service/Method\` procedures and their required least-privilege scope.
pub const REQUIRED_SCOPES: &[(&str, AuthScope)] = &[
${constRows}
];

/// Resolve the mandatory \`AuthScope\` for a ConnectRPC HTTP path (with or without leading \`/\`).
/// Returns \`None\` for unknown procedures so middleware can reject fail-closed.
pub fn required_scope_for_procedure(path: &str) -> Option<AuthScope> {
    let trimmed = path.strip_prefix('/').unwrap_or(path);
    let normalized = format!("/{trimmed}");
    match normalized.as_str() {
${matchArms}
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolves_all_declared_procedures_and_rejects_unknown() {
        assert!(!REQUIRED_SCOPES.is_empty());
        for &(proc_path, expected) in REQUIRED_SCOPES {
            assert_eq!(required_scope_for_procedure(proc_path), Some(expected));
            assert_eq!(
                required_scope_for_procedure(proc_path.trim_start_matches('/')),
                Some(expected)
            );
        }
        assert_eq!(required_scope_for_procedure("/yezelhlev.unknown.v1.Svc/NoSuch"), None);
    }
}
`;
  fs.writeFileSync(path.join(srcDir, 'scopes.rs'), scopesRs);

  const libRs = `#![allow(non_camel_case_types, dead_code, unused_imports, unused_qualifications, clippy::all)]
//! Auto-generated ConnectRPC and Buffa contracts for \`yezelhlev\`.

#[path = "gen/buffa/mod.rs"]
mod __buffa_gen;

#[path = "gen/connect/mod.rs"]
mod __connect_gen;

pub mod scopes;

/// Protobuf messages, enums, algebraic oneofs, and zero-copy views (\`yezelhlev::<domain>::v1::*\`).
pub use __buffa_gen::yezelhlev::*;

/// Fail-closed \`/package.Service/Method\` -> \`AuthScope\` lookup generated from \`MethodOptions\`.
pub use scopes::{REQUIRED_SCOPES, required_scope_for_procedure};

/// ConnectRPC Tower service traits, routers, and typed clients (\`yezelhlev::connect::<domain>::v1::*\`).
pub mod connect {
    pub use crate::__connect_gen::yezelhlev::*;
}

#[doc(hidden)]
pub use __buffa_gen::yezelhlev;
`;
  fs.writeFileSync(path.join(srcDir, 'lib.rs'), libRs);

  fs.writeFileSync(
    path.join(rustDir, 'Cargo.toml'),
    `[package]
name = "yezelhlev"
version = "${SDK_VERSION}"
edition = "2024"
description = "ConnectRPC and Buffa Protobuf contracts for the ninpocho ecosystem"
license = "MIT"

[features]
default = ["json", "gzip", "client", "server", "axum"]
json = ["buffa/json", "buffa-types/json", "connectrpc/json"]
gzip = ["connectrpc/gzip"]
zstd = ["connectrpc/zstd"]
client = ["connectrpc/client"]
server = ["connectrpc/server"]
axum = ["connectrpc/axum"]

[dependencies]
buffa = { version = "0.9.2", default-features = false, features = ["std"] }
buffa-types = { version = "0.9.2", default-features = false, features = ["std"] }
bytes = "1.10"
connectrpc = { version = "0.10.0", default-features = false }
futures = "0.3"
http = "1.2"
http-body = "1.0"
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"
`,
  );
}

packageTypeScript();
packagePython();
packageRust();
console.log('All three SDK packages (TS, Python, Rust) assembled in generated/!');
