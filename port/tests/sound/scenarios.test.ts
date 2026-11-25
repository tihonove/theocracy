// Сценарии звука против эталона (этап 21, критерий 3; таблица и объяснения — stages/21-sound/out/scenarios.md). Запись эталона
// (out/records/<имя>.sound.log, снята stages/21-sound/src/soundlog.py record) → тот же ввод по кадрам в AppSession порта
// (tests/sound/replay.ts) → сверка журналов: сервер игры (1) — строка в строку (кадр, событие, сэмпл, L, R, приоритет,
// канал, вытесненный, прежний канал) и число зондов построек; сервер интерфейса (0) — число строк (кнопки — вид/ввод, заход 3А).
// Бой и заклинания — нестрого (выбор сэмпла человека — игровой ГСЧ, у порта и эталона он разный): событие, группа, L/R.
// Расхождения, которые не исправить в модуле звука, — в KNOWN с причиной (scenarios.md); новое расхождение роняет тест.
import { describe, expect, it } from 'vitest';
import { MEN } from '../../src/sound/table.gen.ts';
import { oracleConsole } from './console.ts';
import { lineKey, looseVerdict, readRec, replay, verdict } from './replay.ts';

const R4 = '10-realm/scenarios/m4-w-22-enter/before.tsg'; // у игрока 19, 22, 25, 31 (этап 10, M4)
const S6 = '5-core/saves/s6-year/X.tsg'; // год партии: лесопилка с рабами, склады (этап 5)

/** Группа сэмпла человека: самая большая группа классов cMan_X, где он есть (сэмпл выбирает игровой ГСЧ внутри группы). */
const groupOf = (f: string): string => {
  let best: readonly string[] = [];
  for (const m of Object.values(MEN)) for (const g of m.groups) if (g.includes(f) && g.length > best.length) best = g;
  return best.length ? `group:${[...new Set(best)].sort().join(',')}` : f;
};

interface Strict { name: string; save: string | null; srv1: number; shift?: (pf: number) => number; known?: (d: string[]) => void; probes?: boolean }
const STRICT: Strict[] = [
  { name: 'province-1', save: null, srv1: 3 },
  { name: 'enter-22-1', save: R4, srv1: 5 },
  { name: 'work-loops-1', save: S6, srv1: 9 },
  { name: 'views-1', save: null, srv1: 11 },
  // прокрутка: камера порта двигается после кадра ядра (AppSession.tick: runner.stepBy, затем shellProvinceFrame), у эталона —
  // до фона в том же кадре: звук порта на кадр позже, значения те же (scenarios.md, С6)
  { name: 'scroll-1', save: null, srv1: 268, shift: pf => (pf > 104 ? pf - 1 : pf) },
  // вход: камера сохранения вне карты (495,146) — эталон ограничивает её до первого кадра (1536,960), порт — после второго:
  // петли фона на кадр 3 вместо 1, громкость та же (С4)
  { name: 'enter-31-1', save: R4, srv1: 7, known: d => expect(d.map(x => x.replace(/^([−+]) (\d+) /, '$1 ')).sort()).toEqual(
    ['+ loop ambient/erdo.wav 0 3 0 1 - -1', '+ loop ambient/siksag2.wav 39 25 0 0 - -1', '+ loop ambient/wind1.wav 3 25 0 2 - -1',
      '− loop ambient/erdo.wav 0 3 0 1 - -1', '− loop ambient/siksag2.wav 39 25 0 0 - -1', '− loop ambient/wind1.wav 3 25 0 2 - -1']) },
];

describe('сценарии против эталона: сервер игры — строка в строку', () => {
  it.each(STRICT.map(s => [s.name, s] as const))('%s', async (_n, sc) => {
    const rec = readRec(sc.name);
    const r = await replay(rec, sc.save);
    const v = verdict(rec, r.log, { shift: sc.shift });
    expect(v.srv[1].oracle).toBe(sc.srv1);
    if (sc.known) sc.known(v.srv[1].diff); else expect(v.srv[1].diff).toEqual([]);
    expect(v.probes.port).toEqual(v.probes.oracle);
    // интерфейс (сервер 0): у порта не больше нажатий, чем у эталона (двойные звуки смены экрана и переключателя вида — заход 3А)
    expect(v.srv[0].port).toBeLessThanOrEqual(v.srv[0].oracle);
  }, 120_000);
});

describe('приказ отряду (order-1): отклики parancs', () => {
  it('сэмплы по порядку = эталону (ГСЧ звука), громкости — тот же набор, кроме одного человека; порядок людей — выделение', async () => {
    const rec = readRec('order-1');
    const r = await replay(rec, null);
    const p = r.log.filter(l => l.srv === 1 && /parancs/.test(l.file) && l.ev === 'play');
    const o = rec.lines.filter(l => l.srv === 1 && /parancs/.test(l.file) && l.ev === 'play');
    expect(o.length).toBe(41);
    expect(p.length).toBe(40);
    // ГСЧ звука: сэмпл i-го отклика не зависит от человека — первые 40 совпадают
    expect(p.map(l => l.file)).toEqual(o.slice(0, 40).map(l => l.file));
    // у эталона выделен ещё один человек (17/0 — слева у края рамки); прочие громкости — тот же набор
    const lr = (ls: readonly { L?: number; R?: number }[]) => ls.map(l => `${l.L}/${l.R}`).sort();
    const extra = [...lr(o)];
    for (const k of lr(p)) extra.splice(extra.indexOf(k), 1);
    expect(extra).toEqual(['17/0']);
    // порядок эталона — по клеткам (y, затем x) ✅ (scenarios.md, С7); у порта — по списку людей
    expect(lineKey(o[0])).toMatch(/parancs13\.wav 26 0 20/);
  }, 120_000);
});

describe('бой и заклинания (нестрого: событие, группа сэмпла, L/R; кадр ±)', () => {
  const LOOSE = [
    { name: 'combat-1', save: '8-combat/battles/B1/start.tsg', same: 11, of: 11 },
    { name: 'spell-moon1-1', save: '9-magic/spells/setup/moon/start.tsg', same: 36, of: 39 },
    { name: 'spell-sun1-1', save: '9-magic/spells/setup/sun/start.tsg', same: 62, of: 69 },
  ];
  it.each(LOOSE.map(s => [s.name, s] as const))('%s', async (_n, sc) => {
    const rec = readRec(sc.name);
    const r = await replay(rec, sc.save, { console: oracleConsole });
    const v = looseVerdict(rec, r.log, groupOf);
    expect(v.oracle).toBe(sc.of);
    expect(v.same).toBeGreaterThanOrEqual(sc.same);
    const near = v.dpf.filter(d => Math.abs(d) <= 4).length; // число: кадров — разброс появления людей консолью и фаз (этапы 8, 9)
    expect(near / v.dpf.length).toBeGreaterThanOrEqual(0.9); // число: доля совпавших строк в пределах ±4 кадров
  }, 120_000);
  it('заклинание: фаза 0 — play 255/255, сразу громкость 0/0 (позиция ещё не задана), по месту — со следующего кадра ✅', async () => {
    const rec = readRec('spell-moon1-1');
    const r = await replay(rec, '9-magic/spells/setup/moon/start.tsg', { console: oracleConsole });
    const seq = (ls: readonly { ev: string; file: string; L?: number; R?: number }[]) =>
      ls.filter(l => /mo0conc/.test(l.file)).slice(0, 3).map(l => `${l.ev} ${l.L}/${l.R}`);
    expect(seq(r.log)).toEqual(seq(rec.lines));
    expect(seq(rec.lines)).toEqual(['play 255/255', 'vol 0/0', 'vol 54/28']);
  }, 120_000);
});
