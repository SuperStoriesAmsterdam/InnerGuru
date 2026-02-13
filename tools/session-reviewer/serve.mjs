import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const MIME = { '.html': 'text/html', '.json': 'application/json' };
const ROOT = path.dirname(new URL(import.meta.url).pathname);

http.createServer((req, res) => {
  const file = req.url === '/' ? '/index.html' : decodeURIComponent(req.url);
  const fp = path.join(ROOT, file);
  if (!fp.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  fs.readFile(fp, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
    res.end(data);
  });
}).listen(3000, '0.0.0.0', () => console.log('Serving on http://0.0.0.0:3000'));
