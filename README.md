# reqlab

A local Postman-style HTTP client. A small Node server (TypeScript, no runtime
dependencies) serves the web app, keeps your workspace in SQLite and runs a proxy
that sends the app's requests for it, so the browser's CORS rules and forbidden
headers don't get in the way.

## Quick start (Docker)

```sh
docker compose up -d --build      # or: npm run docker:up
```

Then open **http://reqlab.localhost** (port 80 on loopback only).
On [OrbStack](https://orbstack.dev) you also get **https://reqlab.local**.

```sh
docker compose logs -f            # logs
docker compose down               # stop (or: npm run docker:down); data stays in ./data
REQLAB_PORT=8080 docker compose up -d   # another host port → http://reqlab.localhost:8080
```

`*.localhost` names resolve to the loopback address in browsers and on macOS, so
no `/etc/hosts` edits are needed. The port is published on both `127.0.0.1` and
`[::1]`, because macOS resolves `reqlab.localhost` to `::1` first.

## Local development

Needs Node **22.18+** (TypeScript runs directly through Node's type stripping; the
server has no build step).

```sh
npm --prefix server install   # dev tools only (typescript, @types/node)
npm run dev                   # API server with --watch on :5050, plus the web dev server if web/ exists
npm test                      # server tests (and web tests once web/ exists)
npm run typecheck             # tsc --noEmit for server (and web)
npm run build                 # build the web app into web/dist
npm start                     # serve API + web/dist on http://localhost:5050
```

There are no npm workspaces: `server/` and `web/` are separate packages with
their own lockfiles; the root `package.json` only has orchestration scripts.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `5050` | Port the server listens on. |
| `HOST` | `127.0.0.1` | Bind address. Docker sets `0.0.0.0` (the published port is still loopback-only). |
| `REQLAB_DATA_DIR` | `./data` | Directory for `reqlab.db`. Created if missing. Relative paths resolve from the repo root. |
| `REQLAB_HOSTS` | `reqlab.localhost,reqlab.local` | Extra hostnames accepted by the Host/Origin guard. `localhost`, `127.0.0.1`, `::1` are always accepted. |
| `REQLAB_LOCALHOST_ALIAS` | unset | Host to dial instead of `localhost`/`127.0.0.1`/`::1`/`0.0.0.0`. Docker sets `host.docker.internal`. |
| `REQLAB_WEB_DIST` | `web/dist` | Built web app served at `/`. Relative paths resolve from the repo root. |
| `REQLAB_PORT` | `80` | Compose only: host port published on `127.0.0.1` and `[::1]`. |

See `.env.example`. Compose reads `.env` automatically.

## Data and backups

Everything (settings, open tabs, collections, saved requests, environments and
history) is in one SQLite file:

- Docker: `./data/reqlab.db` in this directory (bind mount to `/data`).
- Local: `$REQLAB_DATA_DIR/reqlab.db` (default `./data/reqlab.db`).

The database runs in WAL mode, so while the server runs you may also see
`reqlab.db-wal` and `reqlab.db-shm`. To back up:

- **Online:** `sqlite3 data/reqlab.db ".backup backup.db"`, or use the app's
  export (`GET /api/export`, add `?history=true` to include history).
- **Offline:** `docker compose down`, then copy `data/reqlab.db` (on a clean
  shutdown the WAL is folded back into the main file).

Restore by putting the file back (server stopped), or import an export with
`POST /api/import?mode=replace` (or `merge`).

On Linux, create `./data` yourself before the first `docker compose up` so it is
owned by your user (uid 1000 matches the container's `node` user); if Docker
creates it, it is owned by root and the server cannot write to it.

History keeps the newest `historyLimit` entries (default 500). Responses larger
than `historyMaxBodyBytes` (default 1 MiB) are stored without their body.

## Security model

The proxy can reach anything your machine can reach, including localhost and
internal services. That is on purpose, so private addresses are **not** blocked.
What it prevents is other websites using it through your browser:

1. **Loopback only.** The server binds to `127.0.0.1` by default. In Docker it
   binds to `0.0.0.0` inside the container, but Compose publishes the port only
   on `127.0.0.1` and `[::1]`, so other machines can't connect.
2. **Host check (stops DNS rebinding).** `/proxy` and `/api/*` return 403 unless
   the `Host` header's hostname is `localhost`, `127.0.0.1`, `::1` or one of
   `REQLAB_HOSTS`. The port is ignored (so the web dev server can proxy to the API).
3. **Origin check.** If an `Origin` header is present, it must be `http://` or
   `https://` with an allowed hostname. Anything else, including `null`, gets 403.
4. **No CORS.** The server never sends `Access-Control-Allow-*` headers and
   answers every `OPTIONS` on `/proxy` and `/api/*` with 403. `/proxy` needs the
   custom `x-reqlab-meta` header and every `/api/*` mutation needs
   `Content-Type: application/json` (otherwise 415), so a cross-origin browser
   request always needs a preflight, which fails.

`/health` and the static web app are not guarded; they expose nothing.

Every name in `REQLAB_HOSTS` must only ever resolve to this machine. Browsers
hard-wire `*.localhost` to loopback, so `reqlab.localhost` is safe. A `.local` name
is resolved over multicast DNS, so a device on the same network could answer for
`reqlab.local` and rebind it. If you don't use OrbStack's domain, drop it:
`REQLAB_HOSTS=reqlab.localhost`.
On OrbStack, `https://reqlab.local` goes straight to the container's address on
OrbStack's private network, which is reachable from this Mac only.

Anyone who can run code as you on this machine can still use the proxy. It isn't
meant to stop them.

## Calling services on your machine from Docker

Inside a container, `localhost` is the container itself. With
`REQLAB_LOCALHOST_ALIAS=host.docker.internal` (set in `docker-compose.yml`),
requests to `localhost`, `127.0.0.1`, `[::1]` or `0.0.0.0` (including redirects
to them) are dialled at `host.docker.internal` instead, which is your machine.

- The `Host` header still says `localhost:<port>` (unless you set `Host` yourself),
  so dev servers that check it keep working.
- The response's `dialedUrl` shows what was actually dialled, and
  `ServerInfo.localhostAlias` tells the web app that rewriting is on.
- TLS to `https://localhost` is verified against `localhost`, not the alias.
- `extra_hosts: host.docker.internal:host-gateway` makes this work on Linux too.
  There, the host service must listen on an address reachable from the Docker
  bridge (not only `127.0.0.1`). Docker Desktop and OrbStack forward to host
  loopback.

## The proxy

`POST /proxy` carries the request description in the `x-reqlab-meta` header
(base64 of UTF-8 JSON `ProxyMeta`) and the exact outgoing body bytes as its body
(up to 100 MB). It always answers HTTP 200 with a `ProxyResult` JSON envelope,
except 403 (guard) and 405 (not POST). An upstream 4xx/5xx is still `ok: true`.

- Sent through `node:http`/`node:https`, not `fetch`: headers keep their case,
  order and duplicates. The proxy only adds `Host` (if missing), `Authorization`
  from `user:pass@` in the URL (if missing), `Content-Length` (if there is a body,
  or the method isn't GET/HEAD/DELETE/OPTIONS/TRACE/CONNECT, and you sent neither
  it nor `Transfer-Encoding`), and Node's own `Connection` header. Any method can
  carry a body, including GET and DELETE.
- Redirects (301, 302, 303, 307, 308) are followed by hand, up to 10 hops, each
  recorded. A 303 (except after HEAD), or a 301/302 after POST, becomes a GET
  without the body and content headers. 307/308 keep method and body. A redirect
  to another origin drops `Authorization`, `Cookie`, `Proxy-Authorization` and a
  caller-set `Host`.
- gzip, deflate (zlib or raw), br and zstd bodies are decompressed; if that fails
  you get the raw bytes. Bodies are capped at 50 MB with `truncated: true`.
- Errors come back as `{ok:false, error:{code, message}}`: `BAD_META`, `BAD_URL`,
  `TIMEOUT`, `TOO_MANY_REDIRECTS`, `BODY_TOO_LARGE`, or Node's code
  (`ECONNREFUSED`, `ENOTFOUND`, `ERR_INVALID_HTTP_TOKEN`, TLS errors, ...).
- With `history` in the meta, the exchange (success or failure) is saved and
  `historyId` is returned.

The full data model and REST API (`/api/bootstrap`, settings, tabs, collections,
requests, environments, history, export/import) are defined in
[`shared/types.ts`](shared/types.ts), the contract shared by server and web app.
API errors are `{error:{code, message}}` with status 400 (validation), 404, 405,
409 (id already exists), 413 or 415. `GET /api/export` leaves history out unless
called with `?history=true`.

## Web app

React 19 + TypeScript (strict) + Vite, in `web/` with its own package and lockfile.

    npm --prefix web run dev        # Vite on :5173, proxies /api, /proxy, /health to REQLAB_API (default http://127.0.0.1:5050)
    npm --prefix web run build      # typecheck + production build into web/dist (served by the server)
    npm --prefix web run typecheck
    npm --prefix web test           # Vitest unit tests for the pure modules

Structure (`web/src`):
- `lib/` – pure, framework-free, unit-tested logic: exact-preserving JSON formatter, cURL parse/generate,
  URL ↔ params sync, `{{variables}}`, request resolution (auth, body, auto-generated headers), Set-Cookie,
  XML/HTML formatting, content sniffing and charsets, hex dump, download names.
- `api/` – the only code that calls `fetch`: typed `/api/*` client (`ApiError`), `/proxy` and direct sending, in-memory picked files.
- `store/` – Zustand store with actions per area (tabs, workspace, history, send, settings, io), write-behind
  persistence to the server (tabs 400 ms, settings 300 ms), optimistic updates with rollback.
- `features/` – UI by area: shell, tabs, request, response, sidebar, environments, workspace dialogs.
- `ui/` – design-system components (Button, Select, Tabs with sliding indicator, Segmented, Menu, Dialog,
  Tooltip, Toasts, KVTable, Resizer, CodeMirror editor/viewer).
- `styles/` – `tokens.css` (all colours, spacing, type, radii, heights, motion; light + dark), `base.css`, `motion.css`.
- `workers/` – Web Worker that pretty-prints large response bodies.

Key decisions:
- All workspace data lives on the server; the browser keeps only in-memory UI state.
- CodeMirror 6 for every code surface, themed from the CSS tokens. Each tab keeps its editor state
  (selection, undo) and viewer folds and scroll.
- Response bodies are never injected as HTML: the preview iframe uses `sandbox=""` with a `<base>` for relative URLs.
- Fonts (Inter, JetBrains Mono) are self-hosted through @fontsource: no network access needed at runtime.
- Motion follows the review's timings and respects `prefers-reduced-motion`; keyframe names are exposed as
  `--kf-*` custom properties so CSS Modules don't rename them.

## Project structure

```
shared/types.ts          contract: data model, /proxy protocol, REST API
server/
  src/
    index.ts             entry point: start(), graceful shutdown
    app.ts               createApp(config): routing between /health, /proxy, /api, static
    config.ts            env → typed Config
    context.ts           AppContext (config + db) handed to handlers
    validate.ts          hand-written request body guards (400 on bad input)
    static.ts            web/dist serving, SPA fallback, traversal protection
    http/                router, JSON body reader, responses, errors, Host/Origin guard
    proxy/               meta parsing, outbound request, redirects, decoding, localhost alias
    db/                  SQLite open + pragmas, migrations (PRAGMA user_version)
      repos/             settings, tabs, collections (+ requests), environments, history
    api/                 thin route handlers per resource
  scripts/               dev runner, per-package script runner
  test/                  node:test suites (run with `npm test`)
web/                     the web app (separate package)
Dockerfile               multi-stage: build web → runtime with server + web/dist
docker-compose.yml       one service, loopback-only ports, ./data bind mount, OrbStack labels
```
