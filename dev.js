// Local server only. Vercel serves public/ and api/ by itself.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { POST } from './api/ai.js';
import { POST as voice } from './api/voice.js';
import { POST as speak } from './api/speak.js';

const root = path.resolve('public');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.hdr': 'image/vnd.radiance', '.ktx2': 'image/ktx2', '.webp': 'image/webp' };
const port = process.env.PORT || 4321;

http.createServer(async (req, res) => {
  try {
    const route = { '/api/ai': POST, '/api/voice': voice, '/api/speak': speak }[req.url.split('?')[0]];
    if (route && req.method === 'POST') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const headers = { 'content-type': req.headers['content-type'] || 'application/json' };
      const reply = await route(new Request(`http://localhost${req.url}`, { method: 'POST', headers, body: Buffer.concat(chunks) }));
      res.writeHead(reply.status, { 'content-type': reply.headers.get('content-type') || 'application/json' });
      // Piece by piece, so a voice can start before it is complete.
      for await (const part of reply.body || []) res.write(part);
      return res.end();
    }
    const { pathname } = new URL(req.url, 'http://localhost');
    const file = path.join(root, pathname === '/' ? 'index.html' : decodeURIComponent(pathname));
    if (!file.startsWith(root + path.sep)) throw new Error('outside public');
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': /\.(html|js|css)$/.test(file) ? `${types[path.extname(file)]}; charset=utf-8` : types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(data);
  } catch {
    if (res.headersSent) return res.destroy();
    res.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`Naya Sheher: http://localhost:${port}`));
