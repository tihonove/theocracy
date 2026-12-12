// Этап 58: превью сборки для GitHub Pages (dist-pages/, `npm run build:pages`) так, как её отдаёт Pages:
// файлы — только под подпутём (по умолчанию /theocracy/), «/theocracy» → 301 на «/theocracy/», всё прочее (и корень /) — 404.
//   node scripts/pages-preview.ts [--port 5188] [--dir dist-pages] [--base /theocracy/]
// Нужен e2e tests/e2e/pages-site.spec.ts (playwright.pages58.config.ts) и человеку — посмотреть сайт локально.
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import sirv from 'sirv';

const { values } = parseArgs({ options: { port: { type: 'string', default: process.env.PORT ?? '5188' },
  dir: { type: 'string', default: 'dist-pages' }, base: { type: 'string', default: process.env.VITE_BASE || '/theocracy/' } } });
const base = values.base.endsWith('/') ? values.base : values.base + '/';
const dir = resolve(import.meta.dirname, '..', values.dir);
const serve = sirv(dir, { dev: true, etag: true }); // dev: без кэша в памяти — пересборка видна сразу
const notFound = (res: import('node:http').ServerResponse) => { res.statusCode = 404; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); res.end('404'); };

createServer((req, res) => {
  const path = (req.url ?? '/').split('?')[0];
  if (path === base.slice(0, -1)) { res.statusCode = 301; res.setHeader('Location', base + (req.url ?? '').slice(path.length)); res.end(); return; }
  if (!path.startsWith(base)) { notFound(res); return; }
  req.url = '/' + (req.url ?? '/').slice(base.length);
  serve(req, res, () => notFound(res));
}).listen(Number(values.port), () => console.log(`Pages-превью: http://localhost:${values.port}${base} ← ${dir}`));
