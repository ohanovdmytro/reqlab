// `npm run dev`: API server with --watch, plus the web dev server when web/ exists.
// Output is prefixed per process; Ctrl+C (or either process exiting) stops both.

import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

interface Proc { name: string; color: number; cmd: string; args: string[] }

const procs: Proc[] = [
  { name: 'server', color: 36, cmd: process.execPath, args: ['--watch', '--disable-warning=ExperimentalWarning', 'server/src/index.ts'] },
];
if (fs.existsSync(path.join(root, 'web', 'package.json'))) {
  procs.push({ name: 'web', color: 35, cmd: npm, args: ['--prefix', 'web', 'run', 'dev'] });
} else {
  console.log('[dev] web/package.json not found; running the server only.');
}

const children: ChildProcess[] = [];
let stopping = false;

function stopAll(code: number): void {
  if (stopping) return;
  stopping = true;
  for (const c of children) if (c.exitCode === null) c.kill('SIGTERM');
  setTimeout(() => process.exit(code), 3000).unref();
  Promise.all(children.map((c) => (c.exitCode !== null ? null : new Promise((r) => c.once('exit', r))))).then(() => process.exit(code));
}

function pipe(stream: NodeJS.ReadableStream | null, prefix: string, out: NodeJS.WriteStream): void {
  let buf = '';
  stream?.on('data', (chunk: Buffer) => {
    buf += chunk.toString();
    const lines = buf.split('\n');
    buf = lines.pop() ?? '';
    for (const line of lines) out.write(`${prefix} ${line}\n`);
  });
  stream?.on('end', () => { if (buf) out.write(`${prefix} ${buf}\n`); });
}

for (const p of procs) {
  const prefix = `\x1b[${p.color}m[${p.name}]\x1b[0m`;
  const child = spawn(p.cmd, p.args, { cwd: root, env: { ...process.env, FORCE_COLOR: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
  pipe(child.stdout, prefix, process.stdout);
  pipe(child.stderr, prefix, process.stderr);
  child.on('exit', (code) => {
    if (!stopping) console.log(`${prefix} exited with code ${code}; stopping the rest`);
    stopAll(code ?? 1);
  });
  children.push(child);
}

process.on('SIGINT', () => stopAll(0));
process.on('SIGTERM', () => stopAll(0));
