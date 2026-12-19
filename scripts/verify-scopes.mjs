import { localBin, runCapture } from './lib.mjs';

console.log('==> Verifying mandatory MethodOptions (yezelhlev.common.v1.required_scope) across all RPCs...');

const rawJson = runCapture(localBin('buf'), [
  'build',
  '--exclude-imports',
  '-o',
  '-#format=json',
]);

const descriptorSet = JSON.parse(rawJson);
const files = descriptorSet.file ?? [];

const EXTENSION_KEYS = [
  '[yezelhlev.common.v1.required_scope]',
  'yezelhlev.common.v1.required_scope',
];

let totalMethods = 0;
const violations = [];

for (const file of files) {
  const pkg = file.package ?? '';
  for (const svc of file.service ?? []) {
    const fullService = pkg ? `${pkg}.${svc.name}` : svc.name;
    for (const method of svc.method ?? []) {
      totalMethods += 1;
      const fullMethod = `${fullService}/${method.name}`;
      const opts = method.options ?? {};
      let scope = undefined;
      for (const k of EXTENSION_KEYS) {
        if (Object.prototype.hasOwnProperty.call(opts, k)) {
          scope = opts[k];
          break;
        }
      }

      if (!scope || scope === 'AUTH_SCOPE_UNSPECIFIED' || scope === 0) {
        violations.push(`${fullMethod} (${file.name}): missing or unspecified required_scope`);
      } else {
        console.log(`  OK ${fullMethod} -> ${scope}`);
      }
    }
  }
}

if (totalMethods === 0) {
  throw new Error('No RPC methods found in descriptor set — check buf.yaml module path.');
}

if (violations.length > 0) {
  console.error('\nERROR: Fail-closed scope guard rejected the following RPC methods:');
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log(`All ${totalMethods} RPC methods explicitly declare a valid least-privilege AuthScope!`);
