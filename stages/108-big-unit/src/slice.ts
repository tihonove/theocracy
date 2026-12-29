// Срез записи эталона для теста порта (в git): work/108-big-unit/scenarios/<сцена>/{frames.json,rng.json,after.tsg,meta.json} →
// stages/108-big-unit/out/records/<сцена>.json. Запуск: cd stages/108-big-unit/src && node --import ./register.mjs slice.ts <сцена>…
// Сам файл сохранения в git не кладётся: из него — только номера и числа людей отряда, поля отряда и счётчики построек.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { readSave } from '../../../port/src/core/save/index.ts';

const W = join(homedir(), 'workspace/theocracy/work/108-big-unit/scenarios');
const OUT = resolve(import.meta.dirname, '../out/records');
mkdirSync(OUT, { recursive: true });
const json = (p: string): any => JSON.parse(readFileSync(p, 'utf8'));
const STAT = ['index', 'tribe', 'caste', 'hp', 'st', 'att', 'def', 'mhp', 'mst', 'matt', 'mdef', 'xp', 'food', 'doing', 'building', 'sphere', 'nitems', 'x', 'y'];
const pre = (m: any): unknown[] => [...STAT.map(k => m[k]), ...(m.bonus.some((x: number) => x) || m.lead.some((x: number) => x !== 100) ? [m.bonus, m.lead] : [])];
const post = (m: any): unknown[] => [m.index, m.cur[0], m.doing, m.items.length, m.cur.slice(1), m.max, m.building, m.voidPosReason, m.unk100, m.workBuilding ?? 0, m.unk1a0, m.food, m.x, m.y, m.unkB1];

for (const id of process.argv.slice(2)) {
  const D = join(W, id), meta = json(join(D, 'meta.json')), rng = json(join(D, 'rng.json')) as number[][];
  const frames = json(join(D, 'frames.json')) as any[];
  // последний снимок до автобоя: больше всего живых игрока (следующие сняты уже посреди хода — игра идёт, пока мы читаем)
  const alive0 = (f: any): number => (f.men['0'] ? [...f.men['0'].singles, ...f.men['0'].groups.flatMap((g: any) => [g[0], ...g[1]])] : []).filter((m: any) => m.hp > 0 && m.doing !== 2 && m.doing !== 10).length;
  const most = Math.max(...frames.map(alive0)), F = frames.filter(f => alive0(f) === most).at(-1);
  const last = rng.at(-1)!;
  const num = (l: string): number[] => /Player : (\d+)\s+Enemy : (\d+)/.exec(l)!.slice(1).map(Number);
  const s = readSave(new Uint8Array(readFileSync(join(D, 'after.tsg')))), realm = s.game.realm;
  const u = realm.realmUnits.items.filter(x => x.fields[4] === 0).at(-1)!, p = realm.provinces.items[meta.prov];
  const rec = {
    id, before: meta.before, prov: meta.prov, console: meta.console, stat: STAT,
    pre: { frame: F.f, rng: F.rng, men: Object.fromEntries(Object.entries(F.men).filter(([t]) => t !== '9').map(([t, l]: [string, any]) =>
      [t, { groups: l.groups.map(([g, ms]: any) => [pre(g), ms.map(pre)]), singles: l.singles.map(pre) }])) },
    turn: meta.log.filter((l: string) => /Before|After/.test(l)).map(num),
    rngAfter: { count: last[1], x: last[2] },
    after: {
      unit: { fields: u.fields, unkC4: u.unkC4, cmds: u.cmds.items.map(c => [c.cls, c.unk10]), town: u.id },
      groups: u.men.groups.map(g => [post(g.leader), g.members.map(post)]), singles: u.men.singles.map(post),
      owner: p.owner, buildings: p.buildings.map(b => [b.index, b.type, b.menInside, b.workers.length, b.assignedMen.reduce((a, x) => a + x, 0)]),
    },
  };
  writeFileSync(join(OUT, `${id}.json`), JSON.stringify(rec) + '\n');
  const live = [...u.men.groups.flatMap(g => [g.leader, ...g.members]), ...u.men.singles].filter(m => m.cur[0] > 0 && m.doing !== 2 && m.doing !== 10).length;
  console.log(id, 'ход', rec.turn, 'живых в отряде', live, 'ГСЧ', F.rng.count, '→', last[1]);
}
