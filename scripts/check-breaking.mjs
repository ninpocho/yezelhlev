import { spawnSync } from 'node:child_process';
import { localBin, run } from './lib.mjs';

const explicitAgainst = process.env.BUF_BREAKING_AGAINST;

if (explicitAgainst) {
  console.log(`==> Running buf breaking against explicit target: ${explicitAgainst}`);
  run(localBin('buf'), ['breaking', '--against', explicitAgainst]);
  process.exit(0);
}

// Otherwise locate the latest v* semver tag that already contains buf.yaml
const tagsRes = spawnSync('git', ['tag', '--list', 'v*', '--sort=-version:refname'], {
  encoding: 'utf8',
});
const tags = (tagsRes.stdout || '')
  .split(/\r?\n/)
  .map((t) => t.trim())
  .filter(Boolean);

const currentTag =
  process.env.YEZELHLEV_VERSION ||
  (process.env.GITHUB_REF_TYPE === 'tag' ? process.env.GITHUB_REF_NAME : null);

let baselineTag = null;
for (const tag of tags) {
  if (currentTag && tag === currentTag) {
    continue;
  }
  const hasBuf = spawnSync('git', ['cat-file', '-e', `${tag}:buf.yaml`], { stdio: 'ignore' });
  if (hasBuf.status === 0) {
    baselineTag = tag;
    break;
  }
}

if (!baselineTag) {
  console.log(
    '==> Skipping buf breaking: no prior v* tag with buf.yaml exists yet (will enforce automatically once v0.1.0 is tagged).',
  );
  process.exit(0);
}

console.log(`==> Running buf breaking against latest contract tag: ${baselineTag}`);
run(localBin('buf'), ['breaking', '--against', `.git#tag=${baselineTag}`]);
