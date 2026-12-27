// `node server/scripts/each.ts <script>`: runs an npm script in server/, then in
// web/ when web/package.json exists and defines it. Exits non-zero on the first failure.

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const script = process.argv[2];
if (!script) {
  console.error('usage: node server/scripts/each.ts <npm-script>');
  process.exit(2);
}

function scriptsOf(dir: string): Record<string, string> | null {
  const file = path.join(root, dir, 'package.json');
  if (!fs.existsSync(file)) return null;
  return (JSON.parse(fs.readFileSync(file, 'utf8')) as { scripts?: Record<string, string> }).scripts ?? {};
}

for (const dir of ['server', 'web']) {
  const scripts = scriptsOf(dir);
  if (!scripts) continue;
  if (!scripts[script]) {
    console.log(`\n[${dir}] no "${script}" script; skipped`);
    continue;
  }
  console.log(`\n[${dir}] npm run ${script}`);
  const r = spawnSync(npm, ['--prefix', dir, 'run', script], { cwd: root, stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
