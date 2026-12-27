// Localhost alias: inside Docker, "localhost" is the container itself, so
// requests to loopback names are dialled at the host alias instead
// (e.g. host.docker.internal). The Host header keeps the original value.

const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0']);

export interface DialTarget {
  /** Hostname to connect to (no brackets). */
  hostname: string;
  port: number;
  /** True when the loopback hostname was replaced by the alias. */
  rewritten: boolean;
  /** The URL actually dialled (same as the input when not rewritten). */
  dialedUrl: string;
}

export function bareHostname(url: URL): string {
  return url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
}

export function isLoopbackHostname(hostname: string): boolean {
  return LOOPBACK.has(hostname.replace(/^\[|\]$/g, '').toLowerCase());
}

export function resolveDialTarget(url: URL, alias: string | null): DialTarget {
  const hostname = bareHostname(url);
  const port = Number(url.port) || (url.protocol === 'https:' ? 443 : 80);
  if (!alias || !isLoopbackHostname(hostname)) return { hostname, port, rewritten: false, dialedUrl: url.href };
  const dialed = new URL(url.href);
  dialed.hostname = alias.includes(':') && !alias.startsWith('[') ? `[${alias}]` : alias;
  return { hostname: alias.replace(/^\[|\]$/g, ''), port, rewritten: true, dialedUrl: dialed.href };
}
