// Local server only. Vercel serves public/ and api/ by itself.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { POST } from './api/ai.js';

const root = path.resolve('public');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.hdr': 'image/vnd.radiance', '.ktx2': 'image/ktx2', '.webp': 'image/webp' };
const port = process.env.PORT || 4321;

http.createServer(async (req, res) => {
  try {
    if (req.url === '/api/ai' && req.method === 'POST') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const reply = await POST(new Request('http://localhost/api/ai', { method: 'POST', body: Buffer.concat(chunks) }));
      res.writeHead(reply.status, { 'content-type': 'application/json' });
      return res.end(await reply.text());
    }
    const { pathname } = new URL(req.url, 'http://localhost');
    const file = path.join(root, pathname === '/' ? 'index.html' : decodeURIComponent(pathname));
    if (!file.startsWith(root + path.sep)) throw new Error('outside public');
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': /\.(html|js|css)$/.test(file) ? `${types[path.extname(file)]}; charset=utf-8` : types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(data);
  } catch {
    res.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`Naya Sheher: http://localhost:${port}`));
