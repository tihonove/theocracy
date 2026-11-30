// Этап 43, критерий 4: арена-минимум (scripts/arena-lib.ts) — сводка по племенам (провинции, люди по кастам, армия числом,
// ресурсы, жив), набор модулей, сид, воспроизводимость, вывод Markdown; CLI scripts/arena.ts — дымовой запуск.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newGame, type GameState } from '../../src/core/index.ts';
import { PLAY_MODULES } from '../../src/registry.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { gameFile } from '../lib/data.ts';
import { man } from '../lib/realm.ts';
import {
  arenaModules, arenaStart, casteTable, comparable, DEFAULT_SEED, markdownTable, runArena, spreadTable, tribeRow, yearRow,
} from '../../scripts/arena-lib.ts';

const port = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const files = diskFiles();
const init = () => gameFile('data/campaign/init.dat');
const start = (): GameState => newGame(init());

describe('сводка по племени', () => {
  it('старт Prophecy: провинции, люди игрока по кастам, запасы, казна; память ИИ на шаге 0 — армия числом 0', () => {
    const s = start(), r = tribeRow(s, 0);
    expect(r.provinces).toBe(1);
    expect(r.people).toBe(Object.values(r.castes).reduce((a, b) => a + b, 0));
    expect(r.castes.Slave).toBeGreaterThan(0);
    expect(r.stock.corn).toBeGreaterThan(0);
    expect(Object.keys(r.stock)).toEqual(['corn', 'meat', 'wood', 'stone', 'gold', 'jade']);
    expect(r.alive).toBe(true);
    const ai = tribeRow(s, 1);
    expect(s.save.game.empireAI[1]!.state).toBe(0);
    expect(ai.armyNumber).toBe(0); // мусор 0xAAAAAAAA init.dat не считаем
    expect(ai.provinces).toBeGreaterThan(0);
  });
  it('армия числом: память после шага 0 + армии отрядов; люди отряда — в людях; мёртвые и призраки — нет; выбитое племя', () => {
    const s = start(), g = s.save.game, t = 2; // число: племя 2
    const own = g.realm.provinces.items.flatMap((p, i) => (p.owner === t ? [i] : []));
    g.empireAI[t]!.state = 1; // рост
    own.forEach((i, k) => { g.empireAI[t]!.provinces[i].army = 10 * (k + 1); }); // число: армии 10, 20, …
    const proto = structuredClone(g.realm.realmUnits.items[0] ?? null);
    expect(proto).toBeNull(); // в init.dat отрядов нет — собираем свой из провинции
    const unit = { cmds: { items: [] }, currentCmd: 0, unkA4: [], unkC4: 0, province: 0, id: 1, unk28: [], unk2e: [], tail: [],
      fields: [0, 0, 0, 0, t, 0, 0, 0, 0, 0, 0, 0, 7, 0], // число: поле 4 — племя, 12 — армия-число
      men: { groups: [], singles: [man(1, t, 9001), man(1, t, 9002, { doing: 10 }), man(1, t, 9003, { cur: [0, 0, 0, 0] })] } }; // число: номера людей
    g.realm.realmUnits.items.push(unit as never);
    const r = tribeRow(s, t);
    expect(r.armyNumber).toBe(own.reduce((a, _, k) => a + 10 * (k + 1), 0) + 7); // число: армия отряда
    expect(r.units).toBe(1);
    expect(r.castes.Spearman).toBe((tribeRow(start(), t).castes.Spearman ?? 0) + 1); // живой из отряда; призрак и мёртвый — нет
    const dead = tribeRow(s, 8); // число: племя 8 — без провинций, людей и отрядов
    expect(dead).toMatchObject({ provinces: 0, people: 0, units: 0, alive: false, armyNumber: 0, aiMen: 0 });
  });
  it('год: 8 племён; Markdown — строка на год × племя, касты — только ненулевые', () => {
    const s = start(), y = yearRow(s, 0);
    expect(y.tribes.map(r => r.tribe)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    const rep = { years: 0, ai: 'original', seed: DEFAULT_SEED, modules: '', wallMs: 1, outcomes: [], harness: {}, rows: [y] };
    const md = markdownTable(rep).split('\n');
    expect(md).toHaveLength(2 + 8); // число: шапка + 8 племён
    expect(md[2]).toMatch(/^\| 0 \| 0 игрок \| 1 \| \d+ \| 0 \|/);
    expect(md[8]).toContain('6 испанцы');
    expect(casteTable(rep)).toContain('| 0 | 0 игрок | Archer');
    expect(comparable({ ...rep, wallMs: 99 })).toBe(comparable(rep));
    // разброс по сидам: одинаковое — числом, разное — «мин–макс»; годов нет — пропуск
    const s2 = start();
    s2.save.game.realm.provinces.items.find(p => p.owner === 3)!.owner = 1; // число: провинция племени 3 → племени 1
    const rep2 = { ...rep, rows: [yearRow(s2, 0)] };
    const sp = spreadTable([rep, rep2], [0, 5]).split('\n'); // число: год 5 — нет в отчётах
    expect(sp).toHaveLength(2 + 8); // число: шапка + 8 племён года 0
    expect(sp[3]).toBe(`| 0 | 1 | ${y.tribes[1].provinces}–${y.tribes[1].provinces + 1} | 2 | 0 | 2/2 |`);
    expect(sp[2]).toMatch(/^\| 0 \| 0 игрок \| 1 \|/);
  });
});

describe('прогон', () => {
  it('набор: PLAY_MODULES с заменой ai; сид — RandomServer новой партии', () => {
    expect(arenaModules('own')).toBe(PLAY_MODULES.replace('ai=original,', '') + ',ai=own');
    expect(arenaModules('original', 'economy=stub,ai=toy')).toBe('economy=stub,ai=original');
    expect(arenaStart(init()).rng.main).toEqual({ count: 0, x: 42 }); // число: (0, 0x2a) — как у «Single Player»
    expect(arenaStart(init(), 7).rng.main).toEqual({ count: 0, x: 7 }); // число: сид
  });
  it('1 год: тот же сид — те же числа; другой сид — другая партия; харнесс только пускает время', async () => {
    const a = await runArena({ files, years: 1, ai: 'original' });
    const b = await runArena({ files, years: 1, ai: 'original' });
    const c = await runArena({ files, years: 1, ai: 'original', seed: 7 }); // число: другой сид
    expect(comparable(a)).toBe(comparable(b));
    expect(comparable(c)).not.toBe(comparable(a));
    expect(a.rows.map(r => r.year)).toEqual([0, 1]);
    expect(Object.keys(a.harness)).toEqual(['resume']);
    expect(a.rows[1].tribes[1].armyNumber).toBeGreaterThan(0); // оригинал: армия числом растёт
  });
  it('время стоит (осада без осаждённой провинции) — ошибка, не вечный цикл', async () => {
    await expect(runArena({ files, years: 1, ai: 'original', wrap: () => {}, onDay: s => { s.save.game.realm.unk5c0 = 1; s.timer.locks = 1; } }))
      .rejects.toThrow(/время стоит/);
  });
  it('CLI: node scripts/arena.ts --years 1 --ai own --out x.json — Markdown в stdout, JSON и .md рядом', () => {
    const d = mkdtempSync(join(tmpdir(), 'arena-')), out = join(d, 'r.json');
    try {
      const md = execFileSync(process.execPath, ['scripts/arena.ts', '--years', '1', '--ai', 'own', '--seed', '5', '--out', out], { cwd: port, encoding: 'utf8' });
      expect(md).toContain('## Арена: ai=own, 1 лет, сид 5');
      const rep = JSON.parse(readFileSync(out, 'utf8'));
      expect(rep).toMatchObject({ years: 1, ai: 'own', seed: 5 });
      expect(readFileSync(out.replace(/json$/, 'md'), 'utf8')).toBe(md);
      expect(() => execFileSync(process.execPath, ['scripts/arena.ts', '--years', '0'], { cwd: port, stdio: 'pipe' })).toThrow();
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 60_000);
});
