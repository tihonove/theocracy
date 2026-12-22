// Этап 88 (замечание 57): вторжение игрока в провинцию ИИ — порт против записи эталона кадр в кадр: ГСЧ RandomServer и все люди
// провинции (клетка, HP, направление, режим, статус, действие) и мера «плотности прихода» врага. Сцены, съёмка, мера —
// stages/88-enemy-tactics/out/research-oracle.md (съёмка — src/oracle88.py, живой эталон). Выжимка — out/records/enemy-88.json (в git);
// состояние входа — work/88-enemy-tactics/oracle/<сцена>/start.tsg (из сохранений человека, не в git).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { clumps, density, runDigest, SCENES88, type Digest88, type M88 } from './lib/enemy-88.ts';
import { END } from './lib/rng-battles.ts';

const D = JSON.parse(readFileSync(join(repoRoot, 'stages/88-enemy-tactics/out/records/enemy-88.json'), 'utf8')) as Record<string, Digest88>;
/** Сцена → первый кадр расхождения ГСЧ и людей; END — совпало до конца записи. */
const EXPECT: Record<string, { rng: number; men: number }> = {};
const start = (n: string): string => join(SCENES88(), n, 'start.tsg');
const ready = Object.keys(D).filter(n => existsSync(start(n)));

describe('мера плотности прихода (tests/lib/enemy-88.ts)', () => {
  const m = (x: number, tribe: number, hp = 10): M88 => ({ x, y: 0, hp, tribe, caste: 26, doing: 0, mode: 7, status: 0xd, leader: 0, building: 0 });
  it('приход, волны и кучки', () => {
    expect(clumps([{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 6 }])).toEqual([2, 2]);
    const rows = Array.from({ length: 100 }, (_, f) => ({ f: f + 1, men: { 1: m(0, 0), 2: m(60 - f, 1), 3: m(61 - f, 1), 4: m(100 - f, 1) } }));
    const d = density(rows);
    expect([d.contact, d.arrived, d.tLast, d.waves, d.peak, d.blood]).toEqual([51, 3, 40, [2, 1], 2, -1]); // число: к приходу третьего первые двое уже вышли из круга;
  });
});

describe('выжимка эталона', () => {
  it('не меньше 3 сцен; есть с боевым ИИ и без (запрет миссии); у каждой, кроме m8, был контакт', () => {
    const v = Object.values(D);
    expect(v.length).toBeGreaterThanOrEqual(3);
    expect(v.some(d => d.battleAi)).toBe(true);
    expect(v.some(d => !d.battleAi)).toBe(true);
    // m8 (миссия 8): за 600 кадров записи враг к людям игрока не подошёл — сцена сверяет ход кадров, не плотность прихода
    for (const [n, d] of Object.entries(D)) if (n !== 'm8') expect(d.density.contact, n).toBeGreaterThan(0);
  });
});

describe.skipIf(!ready.length)('вторжение: порт против записи эталона', () => {
  it.each(ready)('%s: ГСЧ и люди кадр в кадр, приход врага — те же числа', async n => {
    const d = D[n], exp = EXPECT[n] ?? { rng: END, men: END };
    expect(createHash('sha256').update(readFileSync(start(n))).digest('hex'), 'start.tsg — тот, с которого снята запись').toBe(d.startSha);
    const r = await runDigest(n, d);
    expect(r.battleAi, 'боевой ИИ создан').toBe(d.battleAi);
    expect({ rng: r.rng, men: r.men }).toEqual(exp);
    if (exp.men === END) for (const k of ['own0', 'foe0', 'arrived', 'peak', 'lostFoe', 'lostOwn', 'waves', 'clumpsAt'] as const) expect(r.port[k], k).toEqual(d.density[k]);
  }, 900_000);
});
