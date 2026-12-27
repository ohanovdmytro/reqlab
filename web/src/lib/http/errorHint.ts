/** Plain-language hint for a send error code. */
export function errorHint(code: string | null | undefined, message?: string | null): string {
  const c = String(code ?? '').toUpperCase();
  const m = String(message ?? '');
  if (c === 'ECONNREFUSED') return 'Nothing is accepting connections at that host and port. Check that the server is running and the port is correct.';
  if (c === 'ENOTFOUND' || c === 'EAI_AGAIN') return 'The hostname could not be resolved. Check the spelling, your DNS, or whether you need a VPN.';
  if (/TIMEOUT|ETIMEDOUT|TIMEDOUT/.test(c)) return "No complete response arrived within the timeout. Raise it in the request's Settings tab, or check whether the server is hanging.";
  if (c === 'ECONNRESET' || c === 'EPIPE' || c === 'UND_ERR_SOCKET' || c === 'ECONNABORTED') return 'The connection was closed unexpectedly by the server or something in between (proxy, firewall, TLS mismatch).';
  if (/CERT|SELF_SIGNED|UNABLE_TO_VERIFY|UNABLE_TO_GET_ISSUER|TLS|SSL|EPROTO/.test(c) || /certificate/i.test(m)) return 'TLS/certificate problem. For local or self-signed servers, enable "Ignore TLS errors" in the request\'s Settings tab.';
  if (c === 'EHOSTUNREACH' || c === 'ENETUNREACH' || c === 'EADDRNOTAVAIL') return 'The network path to the host is unavailable. Check your connection, VPN or the address.';
  if (/INVALID_URL|BAD_URL|ERR_INVALID_URL/.test(c)) return 'The URL could not be parsed. Check for spaces, a missing host, or an unresolved {{variable}}.';
  if (/REDIRECT/.test(c)) return 'The server kept redirecting. Inspect the chain with "Follow redirects" turned off.';
  if (c === 'PROXY_UNREACHABLE') return 'The reqlab server is not reachable. Check that it is still running, or switch to Direct mode in Settings.';
  if (c === 'PROXY_FORBIDDEN' || c === 'FORBIDDEN') return 'The local server refused the call. Open reqlab at http://localhost (or 127.0.0.1) rather than another host name or origin.';
  if (/^PROXY_/.test(c)) return 'The local server answered unexpectedly. Check the terminal running it.';
  if (c === 'BAD_META' || c === 'BAD_REQUEST') return 'The server rejected the request description. This usually means an invalid header name/value or URL.';
  if (c === 'FETCH_FAILED') return 'The browser refused or failed the request. Usual causes: CORS (the server does not allow this origin), mixed content, an untrusted certificate, or the host is down. Proxy mode avoids CORS.';
  if (c === 'REQUEST_INVALID') return 'Fix the request and send again.';
  return '';
}

export function errorTitle(code: string): string {
  if (/^PROXY_/.test(code)) return 'The local server did not handle the request';
  if (code === 'REQUEST_INVALID' || code === 'INVALID_URL') return 'The request could not be sent';
  return 'Could not get a response';
}
