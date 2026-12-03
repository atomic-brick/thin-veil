// A local server for testing (npm run serve). It behaves like GitHub Pages
// where that matters: file names are case-sensitive, and a folder serves its
// index.html. It listens only on this computer (localhost), serves only
// files inside the repo, and never serves .git.
//
//   node scripts/serve.mjs          # http://localhost:8080/
//   node scripts/serve.mjs 8081     # another port

import { createServer } from 'node:http';
import { createReadStream, readdirSync, realpathSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Content types by extension. Module scripts and WebAssembly need the right ones to load. */
export const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.task': 'application/octet-stream',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
};

/**
 * The content type for a file name.
 * @param {string} name
 */
export function contentType(name) {
  return CONTENT_TYPES[extname(name).toLowerCase()] ?? 'application/octet-stream';
}

/**
 * True when every segment exists under `root` with exactly this case.
 * Windows would accept the wrong case, but GitHub Pages wouldn't.
 */
function existsWithExactCase(root, segments) {
  let current = root;
  for (const segment of segments) {
    let names;
    try {
      names = readdirSync(current);
    } catch {
      return false;
    }
    if (!names.includes(segment)) return false;
    current = join(current, segment);
  }
  return true;
}

function send(res, status, text, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(`${text}\n`);
}

/**
 * Creates the request handler for a folder.
 * @param {string} root  Folder to serve.
 * @param {{ log?: boolean }} [options]
 * @returns {(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) => void}
 */
export function createHandler(root, { log = true } = {}) {
  const realRoot = realpathSync(root);
  return (req, res) => {
    if (log) res.on('finish', () => console.log(`${res.statusCode} ${req.method} ${req.url}`));

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      send(res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
      return;
    }

    let url;
    let pathname;
    try {
      url = new URL(req.url ?? '/', 'http://localhost');
      pathname = decodeURIComponent(url.pathname);
    } catch {
      send(res, 400, 'Bad request');
      return;
    }

    // Refuse anything that could step outside the repo once decoded.
    const segments = pathname.split('/').filter(Boolean);
    if (pathname.includes('\0') || pathname.includes('\\') || segments.some((s) => s === '.' || s === '..' || s.includes(':'))) {
      send(res, 400, 'Bad request');
      return;
    }
    if (segments.some((s) => s.toLowerCase() === '.git')) {
      send(res, 404, 'Not found');
      return;
    }
    if (!existsWithExactCase(realRoot, segments)) {
      send(res, 404, 'Not found');
      return;
    }

    let file = join(realRoot, ...segments);
    let stat;
    try {
      // A symbolic link must not lead outside the repo.
      const real = realpathSync(file);
      if (real !== realRoot && !real.startsWith(realRoot + sep)) {
        send(res, 404, 'Not found');
        return;
      }
      stat = statSync(real);
      if (stat.isDirectory()) {
        if (!url.pathname.endsWith('/')) {
          send(res, 301, 'Moved', { Location: `${url.pathname}/${url.search}` });
          return;
        }
        if (!existsWithExactCase(real, ['index.html'])) {
          send(res, 404, 'Not found');
          return;
        }
        file = join(real, 'index.html');
        stat = statSync(file);
      } else {
        file = real;
      }
    } catch {
      send(res, 404, 'Not found');
      return;
    }

    res.writeHead(200, {
      'Content-Type': contentType(file),
      'Content-Length': stat.size,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    createReadStream(file).on('error', () => res.destroy()).pipe(res);
  };
}

/**
 * Starts the server on localhost only: 127.0.0.1, plus ::1 when this
 * computer has IPv6, so "localhost" works either way.
 * @param {{ root: string, port: number, hosts?: string[], log?: boolean }} options
 * @returns {Promise<import('node:http').Server[]>}
 */
export async function startServer({ root, port, hosts = ['127.0.0.1', '::1'], log = true }) {
  const handler = createHandler(root, { log });
  const servers = [];
  for (const host of hosts) {
    const server = createServer(handler);
    try {
      await new Promise((done, fail) => {
        server.once('error', fail);
        server.listen(port, host, done);
      });
      servers.push(server);
    } catch (error) {
      // No IPv6 here: 127.0.0.1 is enough.
      if (host === '::1' && ['EADDRNOTAVAIL', 'EAFNOSUPPORT', 'EINVAL'].includes(error.code)) continue;
      for (const started of servers) started.close();
      throw error;
    }
  }
  return servers;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const port = Number(process.argv[2] ?? process.env.PORT ?? 8080);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error(`"${process.argv[2] ?? process.env.PORT}" isn't a port number. Use a number from 1 to 65535, such as 8080.`);
    process.exit(1);
  }
  try {
    await startServer({ root, port });
    console.log(`Serving ${root}`);
    console.log(`Open http://localhost:${port}/ on this computer. Only this computer can connect. Press Ctrl+C to stop.`);
  } catch (error) {
    if (error.code === 'EADDRINUSE') {
      console.error(`Port ${port} is already in use. Stop the other server, or pick another port: node scripts/serve.mjs ${port + 1}`);
    } else {
      console.error(`Couldn't start the server: ${error.message}`);
    }
    process.exit(1);
  }
}
