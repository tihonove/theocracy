// Этап 74: фиксированный перечень сохранений для сплошной проверки кодека (tests/save.test.ts) и сохранений эталона
// (tests/economy-place.test.ts). Раньше тесты перебирали все .tsg под work/ — набор рос с каждым прогоном эталона
// (1850 файлов, 90–150 с, под нагрузкой — таймаут полного check). Теперь в обычном прогоне — перечень из
// tests/save-manifest.json (путь от work/ + sha256 + размер; сами .tsg в git не идут), полный перебор — отдельной командой.
//   Пересоздать перечень: `npm run gen:save-manifest` (детерминирован при том же work/: сортировка, правило ниже).
//   Полный перебор всех .tsg под work/: `npm run test:saves-all`.
// Правило отбора (RULE) — в шапке манифеста; почему так — stages/74-tails/out/research.md, «3. save.test.ts».
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { workDir } from './data.ts';

export const SAVE_MANIFEST = resolve(import.meta.dirname, '../save-manifest.json');

export const RULE = [
  'Пул: все .tsg под work/ (кроме chroot/ и rootfs/); одинаковые по sha256 — один раз (путь человека, закреплённый, со ссылкой',
  'из порта, иначе первый по сортировке; пометки — по всем копиям).',
  'Семья файла: 0-oracle/runs/<префикс имени прогона до первого «-»> (s8, a3, level2…); 0-oracle/saves; иначе <этап>/<подкаталог>.',
  'В перечень идут: (1) сохранения человека — всё под 0-oracle/runs/x39-human/ и human-saves/;',
  '(2) записи эталона, на которые ссылается порт: имя каталога прогона 0-oracle/runs/<имя>/ стоит в тексте port/src,',
  'port/tests, port/states между разделителями / \' " ` (имена сцен в каталогах этапов повторяются от этапа к этапу —',
  'по ним не отбираем, этапы представлены семьями);',
  '(3) от каждой семьи — самый большой файл, файл с самой поздней и с самой ранней датой игры (realm.day).',
  '(4) закреплённые PINNED (файл, на котором держится проверка другого теста; нет в work/ — генератор падает).',
  'Файлы, которые кодек не читает, в перечень не идут (их показывает полный перебор).',
].join(' ');

/** Закреплённые файлы (правило 4): путь от work/ → зачем. */
export const PINNED: Readonly<Record<string, string>> = {
  // tests/economy-place.test.ts: постройки, поставленные в игре мышью (этап 7, ✅ эталон) — Hut (24, 75) и Store1 (33, 103) пров. 25
  '0-oracle/runs/24-hp-bld-a4-s3/save/save00.tsg': 'economy-place: Hut (24, 75) пров. 25',
  '0-oracle/runs/s15-econ-build-t1-1114-122911/save/save00.tsg': 'economy-place: Store1 (33, 103) пров. 25',
};

export interface SaveEntry { path: string; sha256: string; size: number; why: string[] }
export interface SaveManifest { rule: string; pool: { files: number; unique: number; families: number; unreadable: string[] }; entries: SaveEntry[] }

export const sha256 = (b: Uint8Array): string => createHash('sha256').update(b).digest('hex');

/** Все .tsg под work/ (полный перебор и пул отбора), пути от work/, по сортировке. */
export function allWorkTsg(root = workDir()): string[] {
  const out: string[] = [];
  const walk = (d: string, depth: number) => {
    for (const e of readdirSync(d)) {
      const p = join(d, e);
      let st; try { st = statSync(p); } catch { continue; }
      if (st.isDirectory()) { if (depth < 10 && e !== 'chroot' && e !== 'rootfs') walk(p, depth + 1); } // число: глубина обхода
      else if (e.endsWith('.tsg')) out.push(relative(root, p));
    }
  };
  if (existsSync(root)) walk(root, 0);
  return out.sort();
}

/** Семья файла (путь от work/) — см. RULE. */
export function familyOf(rel: string): string {
  const p = rel.split('/');
  if (p[0] === '0-oracle' && p[1] === 'runs') return `0-oracle/runs/${p[2].split('-')[0]}`;
  if (p[0] === '0-oracle') return `0-oracle/${p[1]}`;
  return p.length > 2 ? `${p[0]}/${p[1]}` : p[0];
}

export const isHuman = (rel: string): boolean => rel.startsWith('0-oracle/runs/x39-human/') || rel.startsWith('human-saves/');

export interface PoolFile { path: string; sha256: string; size: number; day: number | null }

/** Отбор по RULE. `text` — текст порта для правила (2); day = null — кодек файл не читает (не берётся). */
export function selectSaves(pool: PoolFile[], text: string, pinned: Readonly<Record<string, string>> = PINNED): SaveManifest {
  const sep = `[/'"\`]`;
  const names = new Map<string, boolean>();
  const refOf = (path: string): string | null => {
    if (!path.startsWith('0-oracle/runs/')) return null;
    const n = path.split('/')[2];
    if (!names.has(n)) names.set(n, n.length >= 3 && new RegExp(`${sep}${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${sep}`).test(text)); // число: короче — слишком общие имена
    return names.get(n)! ? n : null;
  };
  const missing = Object.keys(pinned).filter(p => !pool.some(f => f.path === p));
  if (missing.length) throw new Error(`Нет закреплённых файлов перечня (PINNED): ${missing.join(', ')}`);
  // одинаковые по sha256 — один файл; представитель — путь человека, закреплённый, со ссылкой, иначе первый по сортировке
  const groups = new Map<string, PoolFile[]>();
  for (const f of [...pool].sort((a, b) => a.path < b.path ? -1 : 1)) (groups.get(f.sha256) ?? groups.set(f.sha256, []).get(f.sha256)!).push(f);
  const why = new Map<string, Set<string>>();
  const add = (f: PoolFile, w: string) => (why.get(f.path) ?? why.set(f.path, new Set()).get(f.path)!).add(w);
  const uniq: PoolFile[] = [];
  for (const g of groups.values()) {
    const f = g.find(x => isHuman(x.path)) ?? g.find(x => pinned[x.path]) ?? g.find(x => refOf(x.path)) ?? g[0];
    if (f.day === null) continue;
    uniq.push(f);
    if (g.some(x => isHuman(x.path))) add(f, 'человек');
    for (const n of new Set(g.map(x => refOf(x.path)).filter(x => x !== null))) add(f, `ссылка: ${n}`);
    for (const x of g) if (pinned[x.path]) add(f, `закреплён: ${pinned[x.path]}`);
  }
  uniq.sort((a, b) => a.path < b.path ? -1 : 1);
  const fam = new Map<string, PoolFile[]>();
  for (const f of uniq) {
    const k = familyOf(f.path);
    (fam.get(k) ?? fam.set(k, []).get(k)!).push(f);
  }
  for (const [k, fs] of fam) {
    const pick = (cmp: (a: PoolFile, b: PoolFile) => number) => fs.reduce((a, b) => cmp(a, b) <= 0 ? a : b);
    add(pick((a, b) => b.size - a.size), `${k}: самый большой`);
    add(pick((a, b) => b.day! - a.day!), `${k}: самая поздняя дата`);
    add(pick((a, b) => a.day! - b.day!), `${k}: самая ранняя дата`);
  }
  const entries = uniq.filter(f => why.has(f.path)).map(f => ({ path: f.path, sha256: f.sha256, size: f.size, why: [...why.get(f.path)!] }));
  return { rule: RULE, pool: { files: pool.length, unique: groups.size, families: fam.size, unreadable: pool.filter(f => f.day === null).map(f => f.path) }, entries };
}

/** Текст порта для правила (2): src, tests (кроме самого манифеста), states — .ts и .json. */
export function portText(): string {
  const port = resolve(import.meta.dirname, '../..');
  const parts: string[] = [];
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) { if (e.name !== 'node_modules' && e.name !== '__snapshots__') walk(p); }
      else if (/\.(ts|json)$/.test(e.name) && p !== SAVE_MANIFEST) parts.push(readFileSync(p, 'utf8'));
    }
  };
  for (const d of ['src', 'tests', 'states']) walk(join(port, d));
  return parts.join('\n');
}

export const readManifest = (): SaveManifest => JSON.parse(readFileSync(SAVE_MANIFEST, 'utf8')) as SaveManifest;

/**
 * Файлы перечня с проверкой: нет work/ — понятная ошибка (как workFile); есть work/, но файла перечня нет или sha256 не тот —
 * ошибка со списком файлов (не молчаливый пропуск; пересоздать перечень — `npm run gen:save-manifest`).
 */
export function manifestFiles(filter: (e: SaveEntry) => boolean = () => true): { entry: SaveEntry; bytes: Uint8Array }[] {
  const root = workDir();
  if (!existsSync(root)) throw new Error(`Нет ${root} (общий work/ основного каталога; THEO_WORK) — перечень ${SAVE_MANIFEST} не проверить`);
  const out: { entry: SaveEntry; bytes: Uint8Array }[] = [], bad: string[] = [];
  for (const entry of readManifest().entries.filter(filter)) {
    const p = join(root, entry.path);
    if (!existsSync(p)) { bad.push(`нет файла: ${entry.path}`); continue; }
    const b = readFileSync(p), bytes = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
    if (sha256(bytes) !== entry.sha256) { bad.push(`sha256 не тот: ${entry.path}`); continue; }
    out.push({ entry, bytes });
  }
  if (bad.length) throw new Error(`Перечень tests/save-manifest.json не совпал с ${root} (пересоздать: npm run gen:save-manifest):\n${bad.join('\n')}`);
  return out;
}
