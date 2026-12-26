// Этап 104: партия человека save09 (поздняя Prophecy) против эталона — сутки Realm подряд. Две сцены:
//   save09 — партия как есть (1461/16/13), 62 суток; human — дата за 2 суток до Dragon1 (before.tsg этапа 103), 48 суток.
// Записи — stages/104-save09-divergence/src/oracle104.py (work/104-save09-divergence/scenes, не в git; манифест
// out/manifest-scenes.sha256), срез — out/records/*.json; разбор — out/research.md. Нет work/ — сверка пропускается.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { realmMsgAge, saveGame } from '../src/core/index.ts';
import { readSave } from '../src/core/save/index.ts';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { workDir } from './lib/data.ts';
import { replayScene, type Daily, type SceneRecord } from './lib/late.ts';
import { diffPaths } from './playthrough/lib/control.ts';

type Day = Daily & { cur?: number[] };
type Rec = Omit<SceneRecord, 'daily'> & { daily: Day[]; saves: { file: string; day: number }[]; rnd: { places: string[]; calls: [number, number, number][] } };
const record = (id: string): Rec => JSON.parse(readFileSync(join(repoRoot, 'stages/104-save09-divergence/out/records', `${id}.json`), 'utf8')) as Rec;
const dirOf = (id: string): string => join(workDir(), '104-save09-divergence/scenes', id);
const has = (id: string): boolean => existsSync(join(dirOf(id), 'before.tsg'));

/** Чего .tsg порта от эталона не ждёт: имя сохранения; байт 1 patrol (+0x18a) и место животного, рождённого внутри логова, —
 *  конструктор оригинала их не пишет, в файле — мусор кучи (значения разные у людей одного рождения) ❓ assumptions.md. */
const NOISE = [/^title\./, /\.patrol\.1:/, /\.groups\.\d+\.members\.\d+\.[xy]:/];

/** Эталон, снятый посреди прохода провинций: курсор ещё не вернулся на место — ГСЧ этих суток неполон. */
const midPass = (r: Rec, d: Day): boolean => JSON.stringify(d.cur) !== JSON.stringify(r.daily[0].cur);

describe.each([['save09', 62, [533632]], ['human', 48, []]] as const)('%s: порт = эталон', (id, days, partial) => {
  it('срез эталона: сутки без пропусков, проход провинций всегда замыкает круг', () => {
    const r = record(id);
    expect(r.err).toBeNull();
    expect(r.missed).toEqual([]);
    r.daily.forEach((d, i) => expect(d.day).toBe(r.daily[0].day + i));
    // бюджет 21 мс FUN_081faba0 не исчерпан ни разу: иначе курсор остался бы сдвинут и на следующие сутки
    r.daily.forEach((d, i) => { if (midPass(r, d) && r.daily[i + 1]) expect(midPass(r, r.daily[i + 1])).toBe(false); });
  });

  it.skipIf(!has(id))(`каждые сутки: ГСЧ, владельцы, казна, мана, отношения, ИИ, отряды, миссии; в конце — всё сохранение`, { timeout: 600_000 }, async () => {
    const r = record(id);
    // событие «message» снято посреди следующего суточного шага (письмо державы, EmpireAI_CalculateDiplomacy) — ГСЧ суток не оно
    const rec: Rec = { ...r, events: r.events.filter(e => e.kind !== 'message'), daily: r.daily.map(d => { const c = { ...d }; delete c.cur; return c; }) };
    const run = await replayScene(id, { dir: dirOf(id), rec });
    expect(run.lines).toBe(days);
    // сутки partial: снимок эталона посреди прохода провинций, часть вызовов ГСЧ впереди; остальное сверяется и в них
    for (const day of partial) expect(midPass(r, r.daily.find(d => d.day === day)!), `сутки ${day}`).toBe(true);
    const skip = (day: number, x: string) => (partial as readonly number[]).includes(day) && x.startsWith('rng.');
    expect(run.daily.flatMap(d => d.diff.filter(x => !skip(d.day, x)).map(x => `${d.day} ${x}`))).toEqual([]);

    realmMsgAge(run.s, 1e6); // число: полосу сообщений старит приложение (кадры Realm), харнесс — нет: все сроки вышли
    const port = readSave(saveGame(run.s)), oracle = readSave(new Uint8Array(readFileSync(join(dirOf(id), 'after.tsg'))));
    const diff = diffPaths(port, oracle, '', [], 1e6).filter(x => !NOISE.some(n => n.test(x))); // число: без предела
    expect(diff.slice(0, 20)).toEqual([]); // число: первые пути в сообщении
  });
});

describe('журнал ГСЧ эталона: первые сутки human', () => {
  it('350 вызовов; приплод четырёх логов — 160 (по 20 лам), порт до этапа 104 брал 32', () => {
    const r = record('human');
    const day1 = r.rnd.calls.filter(([c]) => c <= r.daily[1].rng[0]);
    expect(day1.reduce((a, [, n]) => a + n, 0)).toBe(350);
    const lama = day1.filter(([, , p]) => r.rnd.places[p].includes('AnimalBuilding_AssignToMaster'));
    expect(lama.map(([c, n]) => [c, n])).toEqual([[43, 6], [49, 34], [83, 6], [89, 34], [123, 6], [129, 34], [163, 6], [169, 34]]);
  });
});
