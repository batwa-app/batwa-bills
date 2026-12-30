// Serves public/ for local development: npm run dev
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../public', import.meta.url));
const types = {
  html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml',
  png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json',
};

export function serve(port) {
  const server = createServer(async (request, response) => {
    let file = path.join(root, decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
    if (file.endsWith(path.sep)) file = path.join(file, 'index.html');
    try {
      if (!file.startsWith(root)) throw new Error('outside public/');
      const body = await readFile(file);
      response.writeHead(200, { 'content-type': types[path.extname(file).slice(1)] ?? 'text/plain' }).end(body);
    } catch {
      response.writeHead(404).end('Not found');
    }
  });
  return new Promise((ready) => { server.listen(port, '127.0.0.1', () => ready(server)); });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await serve(Number(process.env.PORT ?? 4173));
  console.log(`http://localhost:${server.address().port}`);
}
