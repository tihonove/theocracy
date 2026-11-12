// Записи каталога состояний «с эталона» (port/states/oracle/*.json) из work/5-core/saves/<имя>/:
// файл сохранения (путь от work/, sha256), происхождение (прогоны эталона), и что эталон ПОКАЗАЛ про состояние —
// числа с кадров, прочитанные шрифтом игры (ocr.ts, точное совпадение глифов):
//   Realm: дата, казна; Province Info своей провинции: запасы (Stored ×6), «Storage capacity» занято/всего,
//   числа людей по кастам и построек по типам (значки не распознаём — числа как набор), рождений в год.
//   node --import ./register.mjs catalog.ts
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadGlyphs, readPng, readTexts, type Text } from './ocr.ts';

const MAIN = join(process.env.HOME!, 'workspace/theocracy');
const WORK = join(MAIN, 'work');
const SAVES = join(WORK, '5-core/saves');
const REPO = resolve(import.meta.dirname, '../../..');
const OUT = join(REPO, 'port/states/oracle');
const PY = 'python3 -I stages/5-core/src/oracle.py';
const glyphs = loadGlyphs(join(WORK, '0-oracle/install/data/fonts'));

const DESC: Record<string, string> = {
  init: 'Новая партия Prophecy (init.dat), сразу сохранена в Realm без хода времени — 1419/07/04',
  's0-start': 'Начало Prophecy: провинция → Realm, сохранение без хода времени',
  's1-orders': 'После приказов в провинции: отряд воинов перешёл, поставлена лесопилка у леса, рабы посланы на неё (время Realm не шло)',
  's2-days': 'То же + 4 с времени Realm (несколько суток): лесопилка строится',
  's3-built': 'Шкала времени на максимум до «A Lumberyard has built» (~160 суток)',
  's4-console': 'Консоль в провинции: `man slave 0 20` (+20 рабов), `mannaking 300` (мана 300 по сферам)',
  's5-days': 'Обычная шкала, ещё 3 с времени (несколько суток после консоли)',
  's6-year': 'Максимальная шкала, 8 с времени (~год): рождения, голод, смерти (призраки в списках), выработка',
  's7-days': 'Обычная шкала, ещё 4 с времени (дальше Ацтеки берут провинцию — GAME OVER)',
  settings: 'Д-20: загрузка s3-built, панель настроек (Scroll Speed до упора) → Ok → сохранение Y; выход в меню, снова загрузка X → сохранение Y2',
};

const sha = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');
const num = (t?: Text) => (t ? Number(t.text) : null);
const near = (ts: Text[], x: number, y: number, dx = 30, dy = 3) => ts.find(t => Math.abs(t.y - y) <= dy && Math.abs(t.x - x) <= dx);

export interface Shown {
  frames: { realm: string; info: string; saved?: string };
  /** Дата и казна на верхней полосе Realm после сохранения (кадр saved; время стоит); нет кадра — с кадра realm. */
  date: string | null; treasury: number | null;
  /** Дата на кадре realm до Province Info и сохранения (может отставать на сутки, см. oracle.py save_to). */
  dateBefore: string | null;
  stored: (number | null)[];              // кукуруза, мясо, дерево, камень, золото, нефрит
  storage: { used: number | null; total: number | null };
  people: number[];                       // числа у значков каст (порядок панели)
  buildings: number[];                    // числа у значков построек (порядок панели)
  births: number | null;
}

export function shown(realm: string, info: string, saved?: string): Shown {
  const r0 = readTexts(readPng(realm), glyphs, [0, 0, 800, 30]);
  const r = saved ? readTexts(readPng(saved), glyphs, [0, 0, 800, 30]) : r0;
  const i = readTexts(readPng(info), glyphs);
  // «Storage capacity  1423/ 2300»: '/' стоит отдельно (зазор > 3 пикс.) или слитно с первым числом
  const row = i.filter(t => t.y > 505 && t.y < 525 && t.x > 540);
  const used = row.find(t => /^\d+\/?$/.test(t.text) && t.x < 590);
  const total = row.find(t => /^\d+$/.test(t.text) && t.x > 600);
  return {
    frames: { realm: realm.slice(WORK.length + 1), info: info.slice(WORK.length + 1), ...(saved ? { saved: saved.slice(WORK.length + 1) } : {}) },
    date: r.find(t => t.text.includes('/'))?.text ?? null,
    dateBefore: r0.find(t => t.text.includes('/'))?.text ?? null,
    treasury: num(r.find(t => !t.text.includes('/') && t.x > 500)),
    stored: [282, 311, 340, 369, 398, 427].map(y => num(near(i, 440, y, 25))),
    storage: { used: used ? Number(used.text.replace('/', '')) : null, total: num(total) },
    people: i.filter(t => t.x > 420 && t.x < 790 && t.y > 100 && t.y < 240).map(t => Number(t.text)),
    buildings: i.filter(t => t.x > 40 && t.x < 390 && t.y > 100 && t.y < 240).map(t => Number(t.text)),
    births: num(near(i, 730, 68, 20)),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  mkdirSync(OUT, { recursive: true });
  for (const name of readdirSync(SAVES).sort()) {
    const d = join(SAVES, name);
    const run = existsSync(join(d, 'run.json')) ? JSON.parse(readFileSync(join(d, 'run.json'), 'utf8')) : {};
    const files: Record<string, { file: string; sha256: string }> = {};
    for (const f of ['X.tsg', 'X.dat', 'Y.tsg', 'Y2.tsg', 'Z.tsg', 'W.tsg', 'gamesettings'])
      if (existsSync(join(d, f))) files[f.split('.')[0]] = { file: `5-core/saves/${name}/${f}`, sha256: sha(join(d, f)) };
    const fr = (k: string) => (existsSync(join(d, `${k}-realm.png`)) && existsSync(join(d, `${k}-info.png`))
      ? shown(join(d, `${k}-realm.png`), join(d, `${k}-info.png`), existsSync(join(d, `${k}-saved.png`)) ? join(d, `${k}-saved.png`) : undefined)
      : undefined);
    const entry = {
      name: `oracle/${name}`,
      description: DESC[name] ?? name,
      origin: 'oracle',
      // из корня репозитория; эталон — живой (блокировку берёт oracle.py). s0…s7 — одна партия: пересоздаются вместе
      // (и settings — он грузит s3-built/X); после — числа с кадров (этот скрипт) и манифест.
      recreate: `${name === 'init' ? `${PY} init` : name === 'settings' ? `${PY} settings` : `${PY} play && ${PY} load && ${PY} settings`}` +
        ` && (cd stages/5-core/src && node --import ./register.mjs catalog.ts) && ${PY} manifest`,
      files,
      runs: run,
      shown: { X: fr('X'), Y: fr('Y'), W: fr('W') },
      // ответы консоли разработчика в журнале прогона партии (строки «console| …», этап 0 console.md) — для s4-console
      ...(name === 's4-console' && run.X ? { console: readFileSync(join(run.X, 'game.log'), 'latin1').split('\n').filter(l => l.startsWith('console| ')) } : {}),
    };
    writeFileSync(join(OUT, `${name}.json`), JSON.stringify(entry, null, 1) + '\n');
    console.log(name, Object.keys(files).join(','), JSON.stringify(entry.shown.X ?? entry.shown.Y)?.slice(0, 200));
  }
}
