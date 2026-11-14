// Окно итогов боя cVOBattleStat (этап 8, критерий 9) против кадров эталона: work/8-combat/battles/<B>/rep<k>/summary.png
// (stages/8-combat/src/battles.py, кусок В — снимок окна сразу после конца боя). Числа окна — из meta.json записи
// (свои/враги на старте и выжившие; все бойцы записей — мечники и лучники, категория 2 «Warrior»). Сверяется весь экран; маска —
// только указатель мыши (рисует оболочка, не окно). Совпадение — числом (процент пикселей), остаток записан.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { createFrame, LOCALE_SDB, type Rect } from '../src/view/index.ts';
import { paintPanel, panelUiIdle, STUB_VALUES } from '../src/view/panels/index.ts';
import { battleStatFiles, battleStatPanel, bstatSums, type BattleStatData } from '../src/view/panels/windows/index.ts';
import { workDir } from './lib/data.ts';
import { provRes } from './lib/province-frames.ts';
import { diffArea, dump } from './lib/panel-frames.ts';

const WARRIOR = 2; // число: категория «Warrior» (cMan vslot 0xb4: мечник)
interface Meta { battle: string; rep: number; own: number[]; foe: number[]; survivors: { own: number[]; foe: number[] }; gameOver: boolean }
const meta = (b: string, r: number): Meta => JSON.parse(readFileSync(join(workDir(), `8-combat/battles/${b}/rep${r}/meta.json`), 'utf8'));
const summary = (b: string, r: number) => join(workDir(), `8-combat/battles/${b}/rep${r}/summary.png`);

/** Данные окна по записи: все люди записи — воины (B1, B2, B5 — мечники; B6 — лучник и мечник). */
function dataOf(m: Meta): BattleStatData {
  const col = (n: number) => Array.from({ length: 7 }, (_, k) => (k === WARRIOR ? n : 0)); // число: 7 категорий
  // +0x168 (FUN_081d81d0): есть живые свои, иначе владелец == игрок; владельца перед окном пересчитывает FUN_081c94c0 — враг с
  // бойцами забирает провинцию (B2), никого не осталось (B6) — провинция остаётся игроку: «Victory» 📖 ✅ кадр B6
  const ownerIsPlayer = m.survivors.foe.length === 0;
  return { victory: m.survivors.own.length > 0 || ownerIsPlayer, cols: [col(m.own.length), col(m.survivors.own.length), col(m.foe.length), col(m.survivors.foe.length)] };
}

/** Указатель мыши на кадре (рука у (500, 470) — съёмка battles.py ставит курсор туда) — рисует оболочка, не окно. */
const POINTER: Rect = { x: 496, y: 464, w: 40, h: 40 }; // число: место указателя на кадрах summary
export const CASES = [['B1', 1], ['B1', 3], ['B2', 1], ['B2', 2], ['B2', 3], ['B5', 1], ['B5', 2], ['B5', 3], ['B6', 1], ['B6', 2]] as const;
/** Остаток (пикс., без маски) — прогон 2026-11-14. */
const RESIDUAL: Readonly<Record<string, number>> = { 'B1/1': 0, 'B1/3': 0, 'B2/1': 0, 'B2/2': 0, 'B2/3': 0, 'B5/1': 0, 'B5/2': 0, 'B5/3': 0, 'B6/1': 0, 'B6/2': 0 }; // число: записанные остатки

async function frameOf(d: BattleStatData, focus: string | null = null) {
  const { res, params } = await provRes();
  await res.load([LOCALE_SDB, ...battleStatFiles()]);
  const f = createFrame();
  paintPanel(f, battleStatPanel(d), { state: null as never, province: 0, tribe: 0, res, values: STUB_VALUES, params, ui: { ...panelUiIdle(), focus } });
  return f;
}

describe('окно итогов боя: раскладка', () => {
  it('суммы столбцов — строка People; кнопка Ok', () => {
    expect(bstatSums({ victory: true, cols: [[1, 2], [0], [3, 3, 3], []] })).toEqual([3, 0, 9, 0]);
    const p = battleStatPanel({ victory: false, cols: [[], [], [], []] });
    const btn = p.elements({} as never).find(e => e.kind === 'button');
    expect(btn).toMatchObject({ id: 'bstat-ok', hotkey: 0x48, extraHotkeys: [1], ui: 'bstat-close' }); // число: Return, Escape
  });
});

const have = CASES.filter(([b, r]) => existsSync(summary(b, r)));
describe.skipIf(!have.length)('окно итогов боя против эталона (summary.png)', () => {
  it.each(have.map(([b, r]) => [`${b}/${r}`, b, r] as const))('%s', async (key, b, r) => {
    const m = meta(b, r), d = dataOf(m);
    const f = await frameOf(d);
    dump(`bstat-${b}-${r}`, f);
    const buf = readFileSync(summary(b, r));
    const ref = decodePng(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
    const x = diffArea(f, ref, { x: 0, y: 0, w: 800, h: 600 }, [POINTER]); // число: весь экран
    const pct = (100 * x.matched) / x.total;
    console.log(`итоги ${key}: ${d.victory ? 'Victory' : 'Defeat'} ${d.cols.map(c => c[WARRIOR]).join('/')}: совпало ${x.matched}/${x.total} (${pct.toFixed(3)} %), остаток ${x.residual}, рамка ${JSON.stringify(x.box)}`);
    expect(x.residual).toBeLessThanOrEqual(RESIDUAL[key] ?? 0);
  });
});


// Досъёмка В2 (work/8-combat/panels/summary-*.png, stages/8-combat/out/scenarios.md «досъёмка (кусок В2)»): числа — с кадров
// (полей окна в записях нет): B4 — враги «до» 5 (лучники и копейщики врага поставлены позже начала боя), после — +1 раб (сдавшийся
// враг — рабом победителя); сдача/захват — свой «после» Warrior 1 (жив разведчик; в scenarios.md написано 2 — ошибка текста, во
// «Входящие» не нужно: кадр однозначен), раб до 1; отряд — командир Comm1 и 5 мечников против 5. Сверяется раскладка окна с
// другими категориями и числами. Указатель у каждого кадра свой — маска по месту на кадре.
const W = (n: number) => Array.from({ length: 7 }, (_, k) => (k === WARRIOR ? n : 0)); // число: 7 категорий
const SLAVE = 4; // число: категория «Slave»
const V2: Record<string, { d: BattleStatData; pointer: Rect; focus?: string }> = {
  'summary-battles-B2': { d: dataOf(meta('B2', 1)), pointer: { x: 480, y: 450, w: 80, h: 80 } }, // число: место указателя на кадре
  'summary-battles-B4': { d: { victory: true, cols: [W(10), W(6).map((v, k) => (k === SLAVE ? 1 : v)), W(5), W(0)] }, pointer: { x: 410, y: 405, w: 45, h: 45 }, focus: 'bstat-ok' }, // число: числа и указатель с кадра; указатель над Ok — кнопка в фокусе (Add 8,8,8)
  'summary-capture-surrender': { d: { victory: true, cols: [W(0).map((v, k) => (k === SLAVE ? 1 : v)), W(1), W(1), W(0)] }, pointer: { x: 392, y: 290, w: 45, h: 45 } }, // число: то же
  'summary-squad-fight': { d: { victory: true, cols: [W(6), W(2), W(5), W(0)] }, pointer: { x: 540, y: 480, w: 60, h: 60 } }, // число: то же
};
const v2 = (n: string) => join(workDir(), `8-combat/panels/${n}.png`);
describe.skipIf(!existsSync(v2('summary-squad-fight')))('окно итогов против досъёмки В2', () => {
  it.each(Object.keys(V2))('%s', async name => {
    const { d, pointer, focus } = V2[name];
    const f = await frameOf(d, focus);
    dump(`bstat-${name}`, f);
    const buf = readFileSync(v2(name));
    const ref = decodePng(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
    const x = diffArea(f, ref, { x: 0, y: 0, w: 800, h: 600 }, [pointer]); // число: весь экран
    console.log(`итоги ${name}: совпало ${x.matched}/${x.total} (${((100 * x.matched) / x.total).toFixed(3)} %), остаток ${x.residual}, рамка ${JSON.stringify(x.box)}`);
    expect(x.residual).toBe(0);
  });
});
