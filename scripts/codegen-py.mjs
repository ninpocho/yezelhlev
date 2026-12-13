import fs from 'node:fs';
import path from 'node:path';
import {
  CONTRACTS,
  GENERATED_DIR,
  ensureDir,
  findPythonBin,
  run,
} from './lib.mjs';

const outDir = path.join(GENERATED_DIR, 'python');
fs.rmSync(outDir, { recursive: true, force: true });
ensureDir(outDir);

const pythonBin = findPythonBin();
console.log(`==> Generating Python Pydantic v2 models into generated/python/ (using ${pythonBin})...`);

const moduleNames = [];
for (const name of CONTRACTS) {
  const pyName = name.replace(/-/g, '_');
  const src = path.join(GENERATED_DIR, 'bundled', `${name}.openapi.json`);
  const dst = path.join(outDir, `${pyName}.py`);
  run(pythonBin, [
    '-m',
    'datamodel_code_generator',
    '--input',
    src,
    '--input-file-type',
    'openapi',
    '--output',
    dst,
    '--output-model-type',
    'pydantic_v2.BaseModel',
    '--target-python-version',
    '3.12',
    '--use-annotated',
    '--use-standard-collections',
    '--use-union-operator',
    '--field-constraints',
  ]);
  moduleNames.push(pyName);
}

fs.writeFileSync(path.join(outDir, '__init__.py'), '');

console.log('==> Importing generated Python Pydantic modules to verify validity...');
const importSnippet = moduleNames.map((m) => `import ${m}`).join('; ');
run(pythonBin, [
  '-c',
  `import sys; sys.path.insert(0, r'${outDir}'); ${importSnippet}; print('Imported all ${moduleNames.length} Pydantic modules cleanly!')`,
]);
