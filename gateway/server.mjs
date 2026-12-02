import https from 'node:https';
import net from 'node:net';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, createWebSocketStream } from 'ws';
import { fingerprintFromPem, readFlag, requireScreens } from './lib.mjs';

/**
 * Starts the TLS gateway. Each screen is an explicitly approved loopback VNC
 * port; the client can never ask it to connect anywhere else.
 */
export async function startGateway({ cert, key, screens, bind = '127.0.0.1', port = 0, logger = console }) {
  requireScreens(screens);
  const certificate = readFileSync(cert, 'utf8');
  const privateKey = readFileSync(key, 'utf8');
  const fingerprint = fingerprintFromPem(certificate);

  const routes = new Map(screens.map((screen) => [screen.path, screen]));
  const active = new Map(screens.map((screen) => [screen.path, 0]));

  const server = https.createServer(
    {
      cert: certificate,
      key: privateKey,
      minVersion: 'TLSv1.2',
      maxVersion: 'TLSv1.3',
      honorCipherOrder: true,
    },
    (request, response) => {
      if (request.url === '/healthz' && request.method === 'GET') {
        response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }).end('DLink gateway ok\n');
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
    const path = request.url?.split('?')[0] ?? '';
    const route = routes.get(path);
    if (!route || request.url !== path) {
      socket.destroy();
      return;
    }
    const open = active.get(path) ?? 0;
    if (open >= 4) {
      socket.end('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n');
      return;
    }
    active.set(path, open + 1);
    sockets.handleUpgrade(request, socket, head, (ws) => {
      const stream = createWebSocketStream(ws);
      const tcp = net.connect(route.port, '127.0.0.1');
      tcp.setNoDelay(true);
      stream.setNoDelay?.(true);

      const cleanup = () => {
        active.set(path, Math.max(0, (active.get(path) ?? 1) - 1));
      };
      let closed = false;
      const close = () => {
        if (closed) return;
        closed = true;
        cleanup();
      };

      ws.on('error', () => tcp.destroy());
      ws.on('close', () => {
        close();
        tcp.destroy();
      });
      tcp.on('error', () => stream.destroy());
      tcp.on('close', () => {
        close();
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
    routes: [...routes.values()],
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
  const bind = readFlag(process.argv.slice(2), 'bind', state.bind || '0.0.0.0');
  const port = Number(readFlag(process.argv.slice(2), 'port', state.port ?? 6080));
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('网关端口无效。');

  const gateway = await startGateway({
    cert: process.env.TLS_CERT || path.join(stateDir, 'cert.pem'),
    key: process.env.TLS_KEY || path.join(stateDir, 'key.pem'),
    screens: state.screens,
    bind,
    port,
    logger: { info() {} },
  });

  console.log(`DLink gateway  https://${bind}:${gateway.port}`);
  console.log(`Certificate    sha256:${gateway.fingerprint.match(/.{2}/g).join(':').toUpperCase()}`);
  console.log(`Screens        ${state.screens.map((screen) => `${screen.name}:${screen.port}`).join(', ')}`);
  console.log(`Pairing        ${path.join(stateDir, 'pairing.json')}`);
  console.log('Stop with Ctrl+C. Tokens are never printed; re-run setup to rotate them.');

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
