// Serveur local sans dépendance : sert dist/ et surveille le dossier « saves » de KSP en lecture seule.
import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = resolve(process.env.DIST_DIR ?? fileURLToPath(new URL('../dist', import.meta.url)));
const SAVES = resolve(process.env.SAVES_DIR ?? '/saves');
const PORT = Number(process.env.PORT ?? 8080);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const IGNORED = new Set(['scenarios', 'training', 'missions', 'test_missions']);

async function listSaves() {
  const entries = await readdir(SAVES, { withFileTypes: true }).catch(() => []);
  const saves = await Promise.all(entries.filter((e) => e.isDirectory() && !IGNORED.has(e.name)).map(async (e) => {
    const s = await stat(join(SAVES, e.name, 'persistent.sfs')).catch(() => null);
    return s && { name: e.name, modified: Math.round(s.mtimeMs) };
  }));
  return saves.filter(Boolean).sort((a, b) => b.modified - a.modified);
}

// Interrogation régulière plutôt que fs.watch : les notifications ne traversent pas les volumes Docker sous Windows et macOS.
const clients = new Set();
let snapshot = JSON.stringify(await listSaves());
setInterval(async () => {
  const next = JSON.stringify(await listSaves());
  if (next === snapshot) return;
  snapshot = next;
  for (const c of clients) c.write(`data: ${snapshot}\n\n`);
}, 2000);

createServer(async (req, res) => {
  const send = (code, type, content) => res.writeHead(code, { 'content-type': type, 'x-content-type-options': 'nosniff' }).end(content);
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'text/plain', 'GET uniquement');
    const path = decodeURIComponent(new URL(req.url, 'http://local').pathname);
    if (path === '/api/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
      res.write(`data: ${snapshot}\n\n`);
      clients.add(res);
      req.on('close', () => clients.delete(res));
      return;
    }
    if (path.startsWith('/api/saves/')) {
      const name = path.slice('/api/saves/'.length);
      // Seuls les noms réellement listés sont acceptés : pas de remontée dans l'arborescence.
      if (!(await listSaves()).some((s) => s.name === name)) return send(404, 'text/plain', 'Partie inconnue');
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
      return createReadStream(join(SAVES, name, 'persistent.sfs')).on('error', () => res.destroy()).pipe(res);
    }
    if (path === '/' || path === '/index.html') {
      const html = await readFile(join(DIST, 'index.html'), 'utf8');
      return send(200, TYPES['.html'], html.replace('<head>', '<head>\n<meta name="ksp-server" content="1">'));
    }
    const file = normalize(join(DIST, path));
    if (!file.startsWith(DIST + sep)) return send(404, 'text/plain', 'Introuvable');
    return send(200, TYPES[extname(file)] ?? 'application/octet-stream', await readFile(file));
  } catch {
    if (!res.headersSent) send(404, 'text/plain', 'Introuvable');
  }
}).listen(PORT, () => console.log(`http://localhost:${PORT}  (sauvegardes : ${SAVES})`));
