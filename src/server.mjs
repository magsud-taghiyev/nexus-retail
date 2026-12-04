import { randomBytes } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { loadEnvFile } from 'node:process';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRetail } from './retail.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const cookieName = 'nexus_session';
const sessionSeconds = 8 * 60 * 60;
const maxSessions = 256;
const maxJsonBytes = 64 * 1024;

const demoActors = new Map([
  ['admin', Object.freeze({ id: 1, name: 'Nuray Mərcan', role: 'admin', storeId: null })],
  ['manager', Object.freeze({ id: 2, name: 'Aylin Qumru', role: 'manager', storeId: 1 })],
  ['employee', Object.freeze({ id: 3, name: 'Leyla Dəniz', role: 'employee', storeId: 1 })],
]);

const contentTypes = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/x-icon'],
  ['.jpeg', 'image/jpeg'],
  ['.jpg', 'image/jpeg'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
  ['.webp', 'image/webp'],
  ['.woff2', 'font/woff2'],
]);

class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

function setSecurityHeaders(response) {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  response.setHeader('Content-Security-Policy', [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:", "object-src 'none'", "base-uri 'none'",
    "frame-ancestors 'none'", "form-action 'self'",
  ].join('; '));
}

function sendJson(response, status, data) {
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Cache-Control', 'no-store');
  response.writeHead(status);
  response.end(JSON.stringify(data));
}

function requireTrustedRequest(request) {
  const { host, origin } = request.headers;
  const authority = host?.match(/^(?:localhost|127\.0\.0\.1)(?::([0-9]{1,5}))?$/i);
  if (!authority || Number(authority[1]) > 65535) {
    throw new HttpError(403, 'invalid_origin');
  }
  // The demo is served over loopback HTTP. Browser writes may only originate from this app.
  const scheme = request.socket.encrypted ? 'https' : 'http';
  const expectedOrigin = new URL(`${scheme}://${host}`).origin;
  if ((origin !== undefined && origin !== expectedOrigin)
    || request.headers['sec-fetch-site'] === 'cross-site') {
    throw new HttpError(403, 'invalid_origin');
  }
}

function sessionToken(request) {
  const entries = (request.headers.cookie ?? '').split(';');
  const entry = entries.find((value) => value.trimStart().startsWith(`${cookieName}=`));
  const token = entry?.trim().slice(cookieName.length + 1);
  return token && /^[0-9a-f]{64}$/.test(token) ? token : undefined;
}

function setSessionCookie(request, response, token, seconds) {
  // The production demo listener is loopback HTTP. A TLS wrapper can set Secure automatically.
  const secure = request.socket.encrypted ? '; Secure' : '';
  response.setHeader('Set-Cookie', `${cookieName}=${token}; Path=/; Max-Age=${seconds}; HttpOnly; SameSite=Strict${secure}`);
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

async function readJson(request) {
  const type = request.headers['content-type']?.split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') throw new HttpError(415, 'invalid_input');
  if (Number(request.headers['content-length']) > maxJsonBytes) {
    request.resume();
    throw new HttpError(413, 'invalid_input');
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxJsonBytes) {
      request.resume();
      throw new HttpError(413, 'invalid_input');
    }
    chunks.push(chunk);
  }

  let data;
  try {
    data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } catch {
    throw new HttpError(400, 'invalid_input');
  }
  if (!isObject(data)) throw new HttpError(400, 'invalid_input');
  return data;
}

function methodNotAllowed(response, methods) {
  response.setHeader('Allow', methods.join(', '));
  throw new HttpError(405, 'method_not_allowed');
}

function handleApi(retail, now) {
  const sessions = new Map();
  let signInAttempts = 0;
  let signInWindow = 0;

  return async (request, response, pathname) => {
    const token = sessionToken(request);
    let session = sessions.get(token);
    if (session && session.expiresAt <= now()) {
      sessions.delete(token);
      session = undefined;
    }

    switch (pathname) {
      case '/api/session': {
        if (request.method === 'GET') return sendJson(response, 200, { actor: session?.actor ?? null });
        if (request.method === 'DELETE') {
          sessions.delete(token);
          setSessionCookie(request, response, '', 0);
          return sendJson(response, 200, { actor: null });
        }
        if (request.method !== 'POST') return methodNotAllowed(response, ['GET', 'POST', 'DELETE']);

        const time = now();
        if (time >= signInWindow) {
          signInWindow = time + 60_000;
          signInAttempts = 0;
        }
        if (++signInAttempts > 60) {
          response.setHeader('Retry-After', Math.max(1, Math.ceil((signInWindow - time) / 1000)));
          throw new HttpError(429, 'rate_limited');
        }

        const { role } = await readJson(request);
        const actor = demoActors.get(role);
        if (!actor) throw new HttpError(400, 'invalid_input');

        for (const [key, candidate] of sessions) {
          if (candidate.expiresAt <= time) sessions.delete(key);
        }
        sessions.delete(token);
        if (sessions.size >= maxSessions) throw new HttpError(503, 'unavailable');

        const newToken = randomBytes(32).toString('hex');
        sessions.set(newToken, { actor, expiresAt: time + sessionSeconds * 1000 });
        setSessionCookie(request, response, newToken, sessionSeconds);
        return sendJson(response, 200, { actor });
      }
      case '/api/data': {
        if (request.method !== 'GET') return methodNotAllowed(response, ['GET']);
        if (!session) throw new HttpError(401, 'unauthorized');
        return sendJson(response, 200, retail.snapshot(session.actor));
      }
      case '/api/actions': {
        if (request.method !== 'POST') return methodNotAllowed(response, ['POST']);
        if (!session) throw new HttpError(401, 'unauthorized');
        const { action, payload } = await readJson(request);
        if (typeof action !== 'string' || action.length > 60 || !action || !isObject(payload)) {
          throw new HttpError(400, 'invalid_input');
        }
        if (sessions.get(token) !== session || session.expiresAt <= now()) {
          throw new HttpError(401, 'unauthorized');
        }
        return sendJson(response, 200, retail.mutate(action, payload, session.actor) ?? null);
      }
      default:
        throw new HttpError(404, 'not_found');
    }
  };
}

function isInside(parent, candidate) {
  const child = relative(parent, candidate);
  return child !== '..' && !child.startsWith(`..${sep}`) && !isAbsolute(child);
}

async function staticFile(directory, filename) {
  try {
    const path = await realpath(filename);
    if (!isInside(directory, path)) return undefined;
    const file = await stat(path);
    return file.isFile() ? { path, size: file.size } : undefined;
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return undefined;
    throw error;
  }
}

async function serveFrontend(request, response, pathname, staticRoot) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return methodNotAllowed(response, ['GET', 'HEAD']);
  }

  let requestedPath;
  try {
    requestedPath = decodeURIComponent(pathname);
  } catch {
    throw new HttpError(400, 'invalid_input');
  }
  if (!requestedPath.startsWith('/') || /[\\:\x00-\x1f]/.test(requestedPath)) {
    throw new HttpError(400, 'invalid_input');
  }

  let directory;
  try {
    directory = await realpath(staticRoot);
  } catch (error) {
    if (error?.code === 'ENOENT') throw new HttpError(503, 'unavailable');
    throw error;
  }

  const requestedFile = resolve(directory, `.${requestedPath}`);
  if (!isInside(directory, requestedFile)) throw new HttpError(404, 'not_found');
  let file = await staticFile(directory, requestedFile);
  if (!file && !extname(requestedPath) && !requestedPath.startsWith('/assets/')) {
    file = await staticFile(directory, resolve(directory, 'index.html'));
  }
  if (!file) throw new HttpError(404, 'not_found');

  response.setHeader('Content-Type', contentTypes.get(extname(file.path)) ?? 'application/octet-stream');
  response.setHeader('Content-Length', file.size);
  const hasContentHash = /^\/assets\/[^/]+-[a-zA-Z0-9_-]{8,}\.[a-z0-9]+$/.test(requestedPath);
  response.setHeader('Cache-Control', hasContentHash ? 'public, max-age=31536000, immutable' : 'no-cache');
  response.writeHead(200);
  if (request.method === 'HEAD') return response.end();
  await pipeline(createReadStream(file.path), response);
}

function requestPath(request) {
  const target = request.url ?? '';
  if (!target.startsWith('/') || target.startsWith('//') || target.includes('\\')) {
    throw new HttpError(400, 'invalid_input');
  }
  return new URL(target, 'http://127.0.0.1').pathname;
}

export function createNexusServer({
  dbPath = process.env.NEXUS_DB || resolve(root, 'data', 'nexus.sqlite'),
  staticRoot = resolve(root, 'dist'),
  now = Date.now,
} = {}) {
  if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true });
  const retail = createRetail(dbPath);
  const api = handleApi(retail, now);
  const server = createServer({ headersTimeout: 10_000, requestTimeout: 30_000 }, async (request, response) => {
    setSecurityHeaders(response);
    try {
      requireTrustedRequest(request);
      const path = requestPath(request);
      if (path === '/api' || path.startsWith('/api/')) {
        await api(request, response, path);
      } else {
        await serveFrontend(request, response, path, staticRoot);
      }
    } catch (error) {
      if (response.headersSent || response.destroyed) {
        response.destroy();
        return;
      }
      if (Number.isInteger(error?.status) && error.status >= 400 && error.status < 600
        && typeof error.code === 'string' && /^[a-z][a-z0-9_]{0,59}$/.test(error.code)) {
        sendJson(response, error.status, { code: error.code });
      } else {
        console.error('Nexus Retail request failed.');
        sendJson(response, 500, { code: 'internal_error' });
      }
    }
  });
  server.once('close', () => retail.close());
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const envFile = resolve(root, '.env');
  if (existsSync(envFile)) loadEnvFile(envFile);

  const port = Number(process.env.PORT || 4173);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }
  const server = createNexusServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`Nexus Retail is available at http://127.0.0.1:${port}`);
  });
}
