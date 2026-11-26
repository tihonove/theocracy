// Сценарии звука против эталона (этап 21, критерий 3; таблица и объяснения — stages/21-sound/out/scenarios.md). Запись эталона
// (out/records/<имя>.sound.log, снята stages/21-sound/src/soundlog.py record) → тот же ввод по кадрам в AppSession порта
// (tests/sound/replay.ts) → сверка журналов: сервер игры (1) — строка в строку (кадр, событие, сэмпл, L, R, приоритет,
// канал, вытесненный, прежний канал) и число зондов построек; сервер интерфейса (0) — число строк (кнопки — вид/ввод, заход 3А).
// Бой и заклинания — нестрого (выбор сэмпла человека — игровой ГСЧ, у порта и эталона он разный): событие, группа, L/R.
// Расхождения, которые не исправить в модуле звука, — в KNOWN с причиной (scenarios.md); новое расхождение роняет тест.
import { describe, expect, it } from 'vitest';
import { MEN } from '../../src/sound/table.gen.ts';
import { oracleConsole } from './console.ts';
import { compactPort, lineKey, looseVerdict, readRec, replay, verdict } from './replay.ts';

const R4 = '10-realm/scenarios/m4-w-22-enter/before.tsg'; // у игрока 19, 22, 25, 31 (этап 10, M4)
const S6 = '5-core/saves/s6-year/X.tsg'; // год партии: лесопилка с рабами, склады (этап 5)

/** Группа сэмпла человека: самая большая группа классов cMan_X, где он есть (сэмпл выбирает игровой ГСЧ внутри группы). */
const groupOf = (f: string): string => {
  let best: readonly string[] = [];
  for (const m of Object.values(MEN)) for (const g of m.groups) if (g.includes(f) && g.length > best.length) best = g;
  return best.length ? `group:${[...new Set(best)].sort().join(',')}` : f;
};

/** Пары «− эталон / + порт» строгой сверки (по порядку): событие play, сэмпл человека из той же группы класса (groupOf, как
 *  looseVerdict С8–С10), L, R, приоритет, канал, вытесненный, прежний канал — те же; кадр — в пределах ±4. */
function sameGroupPairs(d: readonly string[]): void {
  const parse = (x: string) => { const [, pf, ev, file, ...rest] = x.split(' '); return { pf: Number(pf), ev, file: `data/sounds/${file}`, rest: rest.join(' ') }; };
  const o = d.filter(x => x.startsWith('−')).map(parse), p = d.filter(x => x.startsWith('+')).map(parse);
  expect(p.length).toBe(o.length);
  o.forEach((a, i) => {
    const b = p[i];
    expect(a.ev, d.join('\n')).toBe('play');
    expect(b.ev).toBe(a.ev);
    expect(/^data\/sounds\/men\//.test(a.file), a.file).toBe(true);
    expect(groupOf(b.file), `${a.file} → ${b.file}`).toBe(groupOf(a.file));
    expect(groupOf(a.file).startsWith('group:'), a.file).toBe(true);
    expect(b.rest).toBe(a.rest);
    expect(Math.abs(b.pf - a.pf)).toBeLessThanOrEqual(4); // число: кадров — как нестрогая сверка С8–С10
  });
}

interface Strict { name: string; save: string | null; srv1: number; shift?: (pf: number) => number; known?: (d: string[]) => void; known0?: string[] }
const STRICT: Strict[] = [
  { name: 'menu-click-1', save: null, srv1: 0 },
  // окно Settings провинции: Soundfx протащен до края — у эталона ползунок без звука (С13)
  // кнопка sound.raw: у эталона звук нажатия в кадре f=397 (pf 99), а «down» в events.log лёг на f=398 — граница кадра записи
  // (assumptions п. 29), порт — по записи, pf 100
  { name: 'settings-1', save: null, srv1: 3, known0: ['− 99 play events/button1.wav 256 256 0 0 - -1', '+ 100 play events/button1.wav 256 256 0 0 - -1'] },
  { name: 'province-1', save: null, srv1: 3 },
  { name: 'enter-22-1', save: R4, srv1: 5 },
  { name: 'work-loops-1', save: S6, srv1: 9 },
  { name: 'views-1', save: null, srv1: 11 },
  // прокрутка: камера — до кадра ядра (AppSession.tick), звук видит её в том же кадре (С6)
  { name: 'scroll-1', save: null, srv1: 268 },
  // вход: камера сохранения вне карты (495,146) — в границы (1536,960) до первого кадра (С3)
  { name: 'enter-31-1', save: R4, srv1: 7 },
  // дракон консолью (С14, cDragon::vslot2 0x8178810): все строки dattack/dragon/ddeath — строка в строку (Play по месту, громкость
  // каждый кадр захода, hide без громкости dattack); расходится только сэмпл смерти людей во взрыве — игровой ГСЧ (как С8):
  // 4 смерти, у каждой сэмпл порта из той же группы класса, что у эталона, остальные поля те же, кадр ±4 (как нестрогая С8–С10)
  { name: 'dragon-1', save: null, srv1: 211, known: d => {
    expect(d).toHaveLength(8); // число: 4 смерти × (− эталон, + порт)
    sameGroupPairs(d);
  } },
];

describe('сценарии против эталона: сервер игры — строка в строку', () => {
  it.each(STRICT.map(s => [s.name, s] as const))('%s', async (_n, sc) => {
    const rec = readRec(sc.name);
    const r = await replay(rec, sc.save, { console: oracleConsole });
    const v = verdict(rec, r.log, { shift: sc.shift });
    expect(v.srv[1].oracle).toBe(sc.srv1);
    if (sc.known) sc.known(v.srv[1].diff); else expect(v.srv[1].diff).toEqual([]);
    expect(v.probes.port).toEqual(v.probes.oracle);
    // интерфейс (сервер 0) — тоже строка в строку: кнопки (свой AO), кнопка вида при смене вида и входе (FUN_080befe0),
    // кнопка паузы cVOTime при запирании времени (С12)
    expect(v.srv[0].diff).toEqual(sc.known0 ?? []);
  }, 120_000);
});

describe('приказ отряду (order-1): отклики parancs', () => {
  it('выделение рамкой (FUN_081dde10): те же 41 человек в том же порядке (ячейки tPtrSet), сэмплы и громкости по порядку = эталону; button1 выбора — в кадр после щелчка', async () => {
    const rec = readRec('order-1');
    const r = await replay(rec, null);
    const p = r.log.filter(l => l.srv === 1 && /parancs/.test(l.file) && l.ev === 'play');
    const o = rec.lines.filter(l => l.srv === 1 && /parancs/.test(l.file) && l.ev === 'play');
    expect(o.length).toBe(41);
    expect(p.length).toBe(41); // человек у края рамки — по пересечению рамок (было 40)
    // ГСЧ звука: сэмпл i-го отклика не зависит от человека
    expect(p.map(l => l.file)).toEqual(o.map(l => l.file));
    const lr = (ls: readonly { L?: number; R?: number }[]) => ls.map(l => `${l.L}/${l.R}`).sort();
    expect(lr(p)).toEqual(lr(o));
    // этап 24, кусок Е: порядок откликов — порядок ячеек набора SelectedMen (FUN_081c1c30), а не списков провинции:
    // приказ берёт выделенных в порядке выделения (app/selection.ts, app/combat-orders.ts selectedOwn) — строка в строку
    expect(p.map(l => `${l.L}/${l.R}`)).toEqual(o.map(l => `${l.L}/${l.R}`));
    expect(compactPort(r.log).lines.filter(l => l.srv === 1 && /parancs/.test(l.file)).map(lineKey)).toEqual(rec.lines.filter(l => l.srv === 1 && /parancs/.test(l.file)).map(lineKey));
    const sel = (ls: readonly { srv: number; file: string; pf: number; ev: string }[]) => ls.filter(l => l.srv === 1 && /button1/.test(l.file) && l.ev === 'play').map(l => l.pf);
    expect(sel(r.log)).toEqual(sel(rec.lines));
  }, 120_000);
});

describe('постройка в дальнем виде (build-1): панель построек, лесопилка, «нельзя», «можно»', () => {
  it('интерфейс строка в строку; cannot / place / button1 выбора рабов — есть; выезд панели (pf 104–115) строго; приказ в дальнем виде (pf 377) строго; остались «нельзя» +1 и стройка epites2', async () => {
    const rec = readRec('build-1');
    const r = await replay(rec, null);
    const v = verdict(rec, r.log);
    expect(v.srv[0].diff).toEqual([]); // кнопки, кнопка вида при открытии сетки (FUN_080fd5d0) и при постановке (0x2c)
    const ev = (ls: readonly { srv: number; ev: string; file: string; pf: number }[], re: RegExp) => ls.filter(l => l.srv === 1 && l.ev === 'play' && re.test(l.file)).map(l => l.pf);
    expect(ev(r.log, /place\.wav/)).toEqual(ev(rec.lines, /place\.wav/)); // [246]
    expect(ev(r.log, /button1\.wav/)).toEqual(ev(rec.lines, /button1\.wav/)); // выбор рабов рамкой в дальнем виде
    // этап 24, кусок Д: выезд боковой панели (cVOSidePanel::vslot2 0x080fd1e0, cVOProvinceMap::vslot2 0x080bfff0) — сервер игры
    // строка в строку на кадрах 104–115: slider3 ×2 PlayLoop в кадре нажатия (ch 4, затем ch 5 was=4), громкость фона по
    // ширине окна каждый кадр, Stop по приезде (pf 115); окно карты (ev=cam) — 785, 770 … 650, 640
    const win = (pf: number) => pf >= 104 && pf <= 115; // число: кадры провинции выезда в записи build-1
    const keys = (ls: readonly (typeof rec.lines[number])[]) => ls.filter(l => l.srv === 1 && win(l.pf)).map(lineKey);
    const port = compactPort(r.log).lines.filter(l => l.srv === 1 && win(l.pf)).map(lineKey);
    expect(port).toEqual(keys(rec.lines));
    expect(port.filter(k => /slider3/.test(k))).toEqual(['104 loop gadgets/slider3.wav 100 100 0 4 - -1', '104 loop gadgets/slider3.wav 100 100 0 5 - 4', '115 stop gadgets/slider3.wav 5']);
    const cw = (cs: readonly { pf: number; w: number }[]) => cs.filter(c => win(c.pf)).map(c => `${c.pf}:${c.w}`);
    expect(cw(r.cams)).toEqual(cw(rec.cams));
    expect(cw(rec.cams)).toHaveLength(11); // число: 11 кадров выезда (160 = 10·15 + 10)
    // до приказа (pf < 377) сервер игры строка в строку, кроме «нельзя»: у эталона — сразу в обработке нажатия (FUN_081e0510
    // case 5), у порта — отказ команды build в такте: кадр +1
    const pfOf = (d: string) => Number(d.split(' ')[1]);
    const ORDER_PF = 377; // число: кадр приказа правым щелчком в дальнем виде в записи build-1 (кусок Е этапа 24)
    expect(v.srv[1].diff.filter(d => pfOf(d) < ORDER_PF)).toEqual(['− 212 play events/cannot.wav 255 255 0 4 - -1', '+ 213 play events/cannot.wav 255 255 0 4 - -1']);
    // этап 24, кусок Е: приказ правой кнопкой в дальнем виде (FUN_081e0510 событие 2; рамка FUN_081de1f0 / FUN_080992d0 — те же
    // 41 раб; цель — постройка в клетке карты FUN_0813bde0) — 56 строк parancs (41 отклик + переигрывания AO) и вытеснение фона и
    // складов (pf 377–381) строка в строку. Осталась одна строка: стройка epites2 (pf 1005) — у порта её нет. Причина —
    // симуляция, не ввод: приказ «в здание» выделенным (FUN_081c0d60) зовёт каждому cProvince::vslot60 0x81d4140 (AssignMan:
    // рабы назначаются на стройку), а команда ядра manToBuilding (combat/orders.ts) только ведёт людей — AssignedMen стройки
    // остаётся 0, и vslot55 стройки (звук, builders 25/8) молчит. Проверено: с назначением в manToBuilding epites2 у порта —
    // pf 1014 (ещё +9 кадров — путь рабов; этап 8/7, «Входящие»). stages/24-ui-tails/out/scenarios.md, кусок Е.
    expect(v.srv[1].diff.filter(d => pfOf(d) >= ORDER_PF)).toEqual(['− 1005 loop builds/epites2.wav 4 0 0 0 - -1']);
  }, 120_000);
});

describe('бой и заклинания (нестрого: событие, группа сэмпла, L/R; кадр ±)', () => {
  const LOOSE = [
    { name: 'combat-1', save: '8-combat/battles/B1/start.tsg', same: 11, of: 11 },
    { name: 'spell-moon1-1', save: '9-magic/spells/setup/moon/start.tsg', same: 37, of: 39 },
    { name: 'spell-sun1-1', save: '9-magic/spells/setup/sun/start.tsg', same: 64, of: 69 },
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
