// Environment → typed config. Nothing else in the server reads process.env.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repository root (server/src/config.ts → ../..). */
export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const LOOPBACK_HOSTS: readonly string[] = ['localhost', '127.0.0.1', '::1'];

export interface Config {
  port: number;
  /** Bind address. */
  host: string;
  /** Directory holding reqlab.db (created on start). */
  dataDir: string;
  /** Lower-cased hostnames accepted by the Host/Origin guard (loopback names + REQLAB_HOSTS). */
  allowedHosts: string[];
  /** Hostname dialled instead of localhost/127.0.0.1/::1/0.0.0.0, or null. */
  localhostAlias: string | null;
  /** Built web app directory. */
  webDist: string;
  version: string;
}

export function readVersion(): string {
  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'server', 'package.json'), 'utf8')) as { version?: unknown };
  return typeof pkg.version === 'string' ? pkg.version : '0.0.0';
}

function parsePort(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n > 65535) throw new Error(`PORT must be an integer 0-65535, got "${raw}"`);
  return n;
}

/** Normalises a hostname for comparison: lower case, no brackets, no trailing dot. */
export function normalizeHostname(h: string): string {
  return h.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
}

function parseHostList(raw: string | undefined, fallback: string[]): string[] {
  const list = raw === undefined ? fallback : raw.split(',');
  return list.map(normalizeHostname).filter(Boolean);
}

function resolveFromRoot(p: string): string {
  return path.isAbsolute(p) ? p : path.resolve(REPO_ROOT, p);
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const extra = parseHostList(env.REQLAB_HOSTS, ['reqlab.localhost', 'reqlab.local']);
  const alias = env.REQLAB_LOCALHOST_ALIAS?.trim();
  return {
    port: parsePort(env.PORT, 5050),
    host: env.HOST?.trim() || '127.0.0.1',
    dataDir: resolveFromRoot(env.REQLAB_DATA_DIR?.trim() || 'data'),
    allowedHosts: [...new Set([...LOOPBACK_HOSTS, ...extra])],
    localhostAlias: alias ? alias : null,
    webDist: resolveFromRoot(env.REQLAB_WEB_DIST?.trim() || 'web/dist'),
    version: readVersion(),
  };
}
