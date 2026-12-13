import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import {
  CONTRACTS,
  CONTRACTS_DIR,
  ROOT_DIR,
  SCHEMAS_DIR,
  listFilesRecursive,
  localBin,
  run,
} from './lib.mjs';

console.log('==> 1/2 Validating JSON Schemas (Draft 2020-12) with Ajv...');
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);

const schemaFiles = listFilesRecursive(SCHEMAS_DIR, '.schema.json');
const loaded = [];

for (const file of schemaFiles) {
  const raw = fs.readFileSync(file, 'utf8');
  const schema = JSON.parse(raw);
  if (!schema.$id) {
    throw new Error(`Schema missing $id: ${path.relative(ROOT_DIR, file)}`);
  }
  ajv.addSchema(schema, schema.$id);
  loaded.push({ file, schema });
}

for (const { file, schema } of loaded) {
  // Compile root and every $defs entry to verify all $refs and keywords
  if (schema.type || schema.oneOf || schema.anyOf || schema.allOf) {
    ajv.compile(schema);
  }
  if (schema.$defs) {
    for (const defName of Object.keys(schema.$defs)) {
      const refUri = `${schema.$id}#/$defs/${defName}`;
      const validateFn = ajv.getSchema(refUri);
      if (!validateFn) {
        throw new Error(`Failed to resolve/compile definition: ${refUri}`);
      }
    }
  }
  console.log(`  OK ${path.relative(ROOT_DIR, file)}`);
}

console.log('\n==> 2/2 Linting OpenAPI 3.1 contracts with Redocly...');
const contractPaths = CONTRACTS.map((name) => path.join(CONTRACTS_DIR, `${name}.openapi.yaml`));
run(localBin('redocly'), ['lint', ...contractPaths]);

console.log('\nAll JSON Schemas and OpenAPI contracts validated cleanly!');
