import https from 'node:https';
import net from 'node:net';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, createWebSocketStream } from 'ws';
import { fingerprintFromPem, readFlag, requireScreens, verifyAccess } from './lib.mjs';

function json(response, status, body) {
  const payload = JSON.stringify(body);
  response
    .writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'content-length': Buffer.byteLength(payload),
    })
    .end(payload);
}

function basicCredentials(request) {
  const header = request.headers.authorization;
  if (typeof header !== 'string' || !/^Basic /i.test(header)) return null;
  const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
  const separator = decoded.indexOf(':');
  if (separator < 0) return null;
  return { user: decoded.slice(0, separator), password: decoded.slice(separator + 1) };
}

/**
 * Starts the TLS gateway. Each screen is an explicitly approved loopback VNC
 * port; the client can never ask it to connect anywhere else.
 */
export async function startGateway({
  cert,
  key,
  screens,
  name = 'DLink',
  access,
  bind = '127.0.0.1',
  port = 0,
  logger = console,
}) {
  requireScreens(screens);
  const certificate = readFileSync(cert, 'utf8');
  const privateKey = readFileSync(key, 'utf8');
  const fingerprint = fingerprintFromPem(certificate);

  const routes = new Map();
  for (const screen of screens) {
    routes.set(screen.path, { screen, requiresAuth: false });
    if (screen.simplePath) routes.set(screen.simplePath, { screen, requiresAuth: true });
  }
  const active = new Map([...routes.keys()].map((route) => [route, 0]));
  const failures = new Map();
  const WINDOW_MS = 60_000;
  const LIMIT = 10;

  const rateLimited = (ip) => {
    const entry = failures.get(ip);
    if (!entry) return false;
    if (Date.now() > entry.reset) {
      failures.delete(ip);
      return false;
    }
    return entry.count >= LIMIT;
  };
  const recordFailure = (ip) => {
    const entry = failures.get(ip);
    if (!entry || Date.now() > entry.reset) {
      failures.set(ip, { count: 1, reset: Date.now() + WINDOW_MS });
    } else {
      entry.count += 1;
    }
  };
  const clearFailures = (ip) => failures.delete(ip);
  const authorized = (request) => {
    const credentials = basicCredentials(request);
    return Boolean(credentials && verifyAccess(access, credentials.user, credentials.password));
  };
  const clientIp = (request) => request.socket.remoteAddress ?? 'unknown';

  const server = https.createServer(
    {
      cert: certificate,
      key: privateKey,
      minVersion: 'TLSv1.2',
      maxVersion: 'TLSv1.3',
      honorCipherOrder: true,
    },
    (request, response) => {
      const pathname = request.url?.split('?')[0] ?? '';
      if (pathname === '/healthz' && request.method === 'GET') {
        response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }).end('DLink gateway ok\n');
        return;
      }
      if (pathname === '/api/info' && request.method === 'GET') {
        json(response, 200, {
          v: 1,
          name,
          access: Boolean(access),
          screens: screens
            .filter((screen) => screen.simplePath)
            .map((screen) => ({ name: screen.name, path: screen.simplePath })),
        });
        return;
      }
      if (pathname === '/api/auth' && request.method === 'GET') {
        if (!access) {
          json(response, 503, { error: 'access_not_configured' });
          return;
        }
        const ip = clientIp(request);
        if (rateLimited(ip)) {
          json(response, 429, { error: 'too_many_attempts' });
          return;
        }
        if (!authorized(request)) {
          recordFailure(ip);
          response.writeHead(401, {
            'content-type': 'application/json; charset=utf-8',
            'www-authenticate': 'Basic realm="DLink"',
            'cache-control': 'no-store',
          }).end(JSON.stringify({ error: 'invalid_credentials' }));
          return;
        }
        clearFailures(ip);
        response.writeHead(204, { 'cache-control': 'no-store' }).end();
        return;
      }
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('not found\n');
    },
  );

  const sockets = new WebSocketServer({
    noServer: true,
    perMessageDeflate: false,
    maxPayload: 16 * 1024 * 1024,
  });

  server.on('upgrade', (request, socket, head) => {
    socket.on('error', () => socket.destroy());
    if (request.headers.upgrade?.toLowerCase() !== 'websocket') {
      socket.destroy();
      return;
    }
    const pathname = request.url?.split('?')[0] ?? '';
    const route = routes.get(pathname);
    if (!route || request.url !== pathname) {
      socket.destroy();
      return;
    }
    if (route.requiresAuth) {
      const ip = clientIp(request);
      if (!access) {
        socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n');
        return;
      }
      if (rateLimited(ip)) {
        socket.end('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
        return;
      }
      if (!authorized(request)) {
        recordFailure(ip);
        socket.end(
          'HTTP/1.1 401 Unauthorized\r\nWWW-Authenticate: Basic realm="DLink"\r\nConnection: close\r\n\r\n',
        );
        return;
      }
      clearFailures(ip);
    }
    const open = active.get(pathname) ?? 0;
    if (open >= 4) {
      socket.end('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
      return;
    }
    active.set(pathname, open + 1);
    sockets.handleUpgrade(request, socket, head, (ws) => {
      const stream = createWebSocketStream(ws);
      const tcp = net.connect(route.screen.port, '127.0.0.1');
      tcp.setNoDelay(true);

      let closed = false;
      const cleanup = () => {
        if (closed) return;
        closed = true;
        active.set(pathname, Math.max(0, (active.get(pathname) ?? 1) - 1));
      };

      ws.on('error', () => tcp.destroy());
      ws.on('close', () => {
        cleanup();
        tcp.destroy();
      });
      tcp.on('error', () => stream.destroy());
      tcp.on('close', () => {
        cleanup();
        stream.destroy();
      });
      stream.on('error', () => tcp.destroy());
      stream.on('close', () => tcp.destroy());
      tcp.pipe(stream).pipe(tcp);
    });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, bind, () => {
      server.off('error', reject);
      resolve();
    });
  });

  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : port;
  logger.info?.(`gateway listening on ${bind}:${actualPort} with ${screens.length} screen(s)`);

  return {
    server,
    sockets,
    port: actualPort,
    bind,
    fingerprint,
    routes: [...routes.values()].map((route) => route.screen),
    async close() {
      for (const client of sockets.clients) client.terminate();
      sockets.close();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

async function main() {
  const stateDir = path.resolve(
    readFlag(process.argv.slice(2), 'state', fileURLToPath(new URL('./.state/', import.meta.url))),
  );
  const routesFile = path.join(stateDir, 'routes.json');
  const state = JSON.parse(readFileSync(routesFile, 'utf8'));
  requireScreens(state.screens);
  if (!state.screens.some((screen) => screen.simplePath)) {
    console.warn('Warning: simple connect is not configured; re-run gateway:setup.');
  }
  const bind = readFlag(process.argv.slice(2), 'bind', state.bind || '0.0.0.0');
  const port = Number(readFlag(process.argv.slice(2), 'port', state.port ?? 6080));
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('网关端口无效。');

  const gateway = await startGateway({
    cert: process.env.TLS_CERT || path.join(stateDir, 'cert.pem'),
    key: process.env.TLS_KEY || path.join(stateDir, 'key.pem'),
    screens: state.screens,
    name: state.name || 'DLink',
    access: state.access,
    bind,
    port,
    logger: { info() {} },
  });

  console.log(`DLink gateway  https://${bind}:${gateway.port}`);
  console.log(`Certificate    sha256:${gateway.fingerprint.match(/.{2}/g).join(':').toUpperCase()}`);
  console.log(`Screens        ${state.screens.map((screen) => `${screen.name}:${screen.port}`).join(', ')}`);
  console.log(`Pairing        ${path.join(stateDir, 'pairing.json')}`);
  if (state.access) {
    console.log(`Access user    ${state.access.user}`);
    console.log(`Access file    ${path.join(stateDir, 'access.txt')}`);
  } else {
    console.log('Access         not configured (simple connect disabled)');
  }
  console.log('Stop with Ctrl+C. Secrets are only written to the 0600 state files.');

  const shutdown = async () => {
    await gateway.close();
    process.exit(0);
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  main().catch((error) => {
    console.error(`DLink gateway failed: ${error.message}`);
    process.exit(1);
  });
}
