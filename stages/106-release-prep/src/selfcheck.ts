// Этап 106: проверить сам скрипт check-steam.ts на нашей CD-копии и на испорченных (критерий 3). Копии — жёсткими ссылками в
// ~/workspace/theocracy/work/106-release-prep/selfcheck (места почти не занимают), после прогона удаляются.
//   node stages/106-release-prep/src/selfcheck.ts            — все варианты, четыре из них с браузером (≈ 10 мин)
//   node stages/106-release-prep/src/selfcheck.ts --no-e2e   — без браузера (≈ 2 мин)
//   node stages/106-release-prep/src/selfcheck.ts zip lower  — только названные
// Печатает таблицу Markdown; код 0 — все варианты дали ожидаемый ответ.
import { spawnSync } from 'node:child_process';
import { existsSync, linkSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { requiredPaths } from '../../../port/src/platform/node/game-manifest.ts';
import type { Report } from './steam-lib.ts';

const ws = join(homedir(), 'workspace/theocracy'), SRC = join(ws, 'raw/installed'), VIDEO = join(ws, 'raw/video'), AUDIO = join(ws, 'raw/audio');
const WORK = join(ws, 'work/106-release-prep/selfcheck'), REPORTS = join(ws, 'work/106-release-prep/reports');
if (!existsSync(join(SRC, 'data'))) { console.error(`Нет нашей копии игры: ${SRC}`); process.exit(2); }

const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true, recursive: true }).filter(e => e.isFile()).map(e => relative(d, join(e.parentPath, e.name)));
const game = walk(SRC).filter(p => p !== '_extract.log');
const link = (from: string, to: string) => { mkdirSync(dirname(to), { recursive: true }); linkSync(from, to); };
/** Копия игры ссылками: имена — name(p), null — не класть. */
const lay = (dir: string, name: (p: string) => string | null = p => p) => { for (const p of game) { const n = name(p); if (n) link(join(SRC, p), join(dir, n)); } };
/** Новый файл (старая ссылка снимается — исходник не тронут). */
const put = (f: string, b: Uint8Array | string) => { rmSync(f, { force: true }); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, b); };
const MAP = 'data/campaign/map/realm/map25.map', required = requiredPaths();

interface Case { id: string; what: string; want: 0 | 1; e2e?: boolean; expect: RegExp; make(dir: string): string }
const CASES: Case[] = [
  { id: 'full', what: 'наша копия целиком: игра + `movie/` + музыка WAV, папкой', want: 0, e2e: true, expect: /1970 из 1970/, make(d) {
    lay(d); for (const p of walk(VIDEO)) link(join(VIDEO, p), join(d, 'movie', p)); for (const p of walk(AUDIO)) link(join(AUDIO, p), join(d, 'music', p)); return d; } },
  { id: 'zip', what: 'zip папки игры', want: 0, e2e: true, expect: /1970 из 1970/, make(d) {
    lay(join(d, 'Theocracy')); const z = spawnSync('zip', ['-q', '-r', '-1', 'Theocracy.zip', 'Theocracy'], { cwd: d }); if (z.status !== 0) throw new Error('zip не собрался');
    rmSync(join(d, 'Theocracy'), { recursive: true }); return join(d, 'Theocracy.zip'); } },
  { id: 'required', what: 'только обязательные файлы', want: 0, e2e: true, expect: /1970 из 1970/, make(d) { lay(d, p => (required.has(p) ? p : null)); return d; } },
  { id: 'lower', what: 'все имена в нижнем регистре, во вложенной папке', want: 0, e2e: true, expect: /1970 из 1970/, make(d) { lay(d, p => `steamapps/common/theocracy/${p.toLowerCase()}`); return d; } },
  { id: 'upper', what: 'все имена в верхнем регистре', want: 0, expect: /1970 из 1970/, make(d) { lay(d, p => p.toUpperCase()); return d; } },
  { id: 'missing', what: `нет обязательного файла (${MAP})`, want: 1, expect: /Не хватает обязательных файлов: 1 из/, make(d) { lay(d, p => (p === MAP ? null : p)); return d; } },
  { id: 'optional', what: 'нет справки и сценариев (необязательное)', want: 0, expect: /1970 из 1970/, make(d) { lay(d, p => (/^data\/(help|scenario)\//.test(p) ? null : p)); return d; } },
  { id: 'changed', what: 'изменён обязательный (data/selap.txt — баланс) и theocracy.exe', want: 0, expect: /1 из 1970 — другой версии[\s\S]*selap\.txt/, make(d) {
    lay(d); put(join(d, 'data/selap.txt'), Buffer.concat([readFileSync(join(SRC, 'data/selap.txt')), Buffer.from('\r\n')])); put(join(d, 'theocracy.exe'), 'MZ другая сборка'); return d; } },
  { id: 'extra', what: 'лишние файлы (steam_api.dll, сохранение, polish.sdb, mp3)', want: 0, expect: /1970 из 1970/, make(d) {
    lay(d); for (const f of ['steam_api.dll', 'save/save00.tsg', 'data/locale/polish.sdb', 'music/01.mp3']) put(join(d, f), 'ID3 лишний'); return d; } },
  { id: 'list', what: 'только список sha256 (полные пути Windows)', want: 0, expect: /только список sha256/, make(d) {
    const sums = readFileSync(join(import.meta.dirname, '../../0-oracle/out/manifest-install.sha256'), 'utf8').trim().split('\n');
    put(join(d, 'steam-sha256.txt'), Buffer.from('\ufeff' + sums.map(l => `${l.slice(0, 64).toUpperCase()}\t1\tC:\\Users\\Someone\\Steam\\steamapps\\common\\Theocracy\\${l.slice(66).replace(/\//g, '\\')}`).join('\r\n'), 'utf16le')); return d; } },
  { id: 'nothing', what: 'не игра (одна картинка)', want: 1, expect: /не нашлось/, make(d) { put(join(d, 'photo.jpg'), 'x'); return d; } },
];

const args = process.argv.slice(2), noE2e = args.includes('--no-e2e'), only = args.filter(a => !a.startsWith('--'));
const rows: string[] = [];
let bad = 0;
mkdirSync(REPORTS, { recursive: true });
for (const c of CASES.filter(x => !only.length || only.includes(x.id))) {
  const dir = join(WORK, c.id);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  try {
    const out = join(REPORTS, `${c.id}.md`), browser = !!c.e2e && !noE2e;
    rmSync(out.replace('.md', '.json'), { force: true });
    const r = spawnSync(process.execPath, [join(import.meta.dirname, 'check-steam.ts'), c.make(dir), '--label', c.what, '--out', out, ...(browser ? [] : ['--no-e2e'])], { encoding: 'utf8', maxBuffer: 1 << 28 });
    if (!existsSync(out.replace('.md', '.json'))) throw new Error(`${c.id}: отчёта нет, код ${r.status}: ${r.stderr}`);
    const j = JSON.parse(readFileSync(out.replace('.md', '.json'), 'utf8')) as Report, k = j.compare;
    const good = r.status === c.want && c.expect.test(j.verdict.lines.join('\n')) && !/Someone/.test(JSON.stringify(j));
    if (!good) { bad++; console.error(`${c.id}: не то, что ждали (код ${r.status}, ждали ${c.want})\n${j.verdict.lines.join('\n')}\n${r.stdout.slice(-3000)}\n${r.stderr.slice(-2000)}`); }
    rows.push(`| ${c.what} | ${c.want} | ${r.status} | ${k.requiredSame} / ${k.missing.filter(f => f.role === 'required').length} / ${k.changed.filter(f => f.role === 'required').length} | ` +
      `${k.missing.length} / ${k.changed.length} / ${k.extra.length} | ${k.renamed} | ${j.music.accepted.length} / ${j.video.port.length} | ${typeof j.e2e === 'string' ? '—' : j.e2e.ok ? 'прошла' : 'НЕ прошла'} | ${good ? 'да' : '**НЕТ**'} |`);
    console.error(`${c.id}: ${good ? 'как ждали' : 'НЕ как ждали'}`);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
rmSync(WORK, { recursive: true, force: true });
console.log(['| Копия | Ждали код | Код | Обязательные: совпали / нет / другие | Все: нет / другие / лишние | Другой регистр | Дорожек / роликов возьмёт порт | Партия в браузере | Как ждали |', '|---|---|---|---|---|---|---|---|---|', ...rows].join('\n'));
process.exitCode = bad ? 1 : 0;
