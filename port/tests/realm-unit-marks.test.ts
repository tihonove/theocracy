// Этап 34, замечание человека 6 («не меняется вид отряда на карте Realm — в оригинале значок разный по составу»).
// Оригинал: FUN_0812bfd0 / FUN_0812bf60 (флаги состава cRealmUnit +0xcc..+0xd0 по касте живых людей отряда), FUN_0812cc80 (у своих
// поверх фигурки nepeseg.spn — картинки nepeseg{p,h,l,s,t}.raw; у выделенного (+0x4d) — data/8/select.raw под фигуркой),
// FUN_0812e010 (картинки и привязка). Документ: stages/34-feedback-4/out/feedback.md, «Строка 6».
// Кадры эталона: work/10-realm/scenarios/{m2-sl-31,m3-l-22}/after.png (свои отряды: лама-караван, раб, мечники) — снимал
// stages/10-realm/src/realm_oracle.py; work/14-panels/frames/trade-s5-days/unit-click1.png (выделенный отряд племени 5).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePng } from '@loaders/node/pngread.ts';
import { CASTES, MS_PER_DAY_AT_SCALE_1, paramsFromSelap, SELAP_PATH, type GameState, type Man } from '../src/core/index.ts';
import { compareRgba, createFrame, mapOrigin, paintRealm, realmViewOf, UNIT_HOTSPOT, UNIT_MARKS, unitMarks } from '../src/view/index.ts';
import { stateLabFrame } from '../src/app/lab-views.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { MARK_UNITS, REALM_MARK_STATES } from '../states/built/realm-marks.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { workDir } from './lib/data.ts';
import { flat, scenDir, scenState } from './lib/realm-oracle.ts';
import { catalogState } from './lib/realm-data.ts';
import { shellRes } from './lib/shell-frames.ts';

/** switch FUN_0812bf60 (cRealmUnit.c) дословно: номер флага (+0xcc + i) ← касты (cMan +0xb3). */
const SWITCH: Record<number, number[]> = {
  0: [0, 0x15, 0x16, 0x17, 0x18],
  1: [1, 2, 6, 10, 0x1a, 0x21, 0x22, 0x23, 0x28],
  2: [0x1c],
  3: [7, 8, 0xe, 0x13, 0x14, 0x19],
  4: [0x20],
};
const man = (caste: number, hp = 10, doing = 0): Man => ({ casteField: caste, caste, cur: [hp, 0, 0, 0], doing } as unknown as Man);

describe('состав отряда → значки (FUN_0812bfd0 + FUN_0812bf60)', () => {
  it('имена каст UNIT_MARKS = номера switch FUN_0812bf60; прочие касты значка не дают', () => {
    UNIT_MARKS.forEach((m, i) => expect(m.castes.map(n => CASTES.indexOf(n)).sort((a, b) => a - b)).toEqual(SWITCH[i]));
    const marked = new Set(Object.values(SWITCH).flat());
    for (let c = 0; c < CASTES.length; c++) {
      expect(unitMarks({ groups: [], singles: [man(c)] })).toEqual(marked.has(c) ? [Object.keys(SWITCH).map(Number).find(i => SWITCH[i].includes(c))] : []);
    }
  });
  it('считаются лидер, члены и одиночки; мёртвые (HP 0), умирающие (doing 2), призраки (10) — нет; порядок — по флагам', () => {
    const SW = CASTES.indexOf('Swordsman'), SL = CASTES.indexOf('Slave'), LAMA = CASTES.indexOf('Lama'), PR = CASTES.indexOf('JudasPriest');
    const T = CASTES.indexOf('Trader'), C1 = CASTES.indexOf('Comm1');
    expect(unitMarks({ groups: [{ leader: man(C1), members: [man(SW)] }], singles: [man(T), man(SL)] })).toEqual([1, 3, 4]);
    expect(unitMarks({ groups: [{ leader: man(C1, 0), members: [man(LAMA)] }], singles: [] })).toEqual([2]); // член мёртвого лидера — в счёт
    expect(unitMarks({ groups: [], singles: [man(PR, 0), man(SL, 5, 2), man(T, 5, 10)] })).toEqual([]);
    expect(unitMarks({ groups: [], singles: [] })).toEqual([]);
  });
});

let gradient: number | undefined;
async function frameOf(s: GameState, sel?: number[]) {
  gradient ??= paramsFromSelap(await diskFiles().read(SELAP_PATH)).MANA_GRADIENT;
  const { res } = await shellRes();
  const f = createFrame();
  const v = realmViewOf(s, { manaGradient: gradient, msAtScale1: MS_PER_DAY_AT_SCALE_1, sel });
  paintRealm(f, res, v);
  return { f, v };
}
function png(path: string) {
  const b = readFileSync(path);
  return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
}
/** Курсор эталона после съёмки — у правого края (760, 300) с размахом указателя; кроме него кадр совпадает целиком. */
const CURSOR = (x: number, y: number) => x >= 736 && y >= 280 && y < 360;

describe('Realm со своими отрядами против кадров эталона — весь кадр, кроме курсора', () => {
  for (const id of ['m2-sl-31', 'm3-l-22']) {
    it(`${id}/after: караван лам (значок l), раб (s), мечники (h); отряд ИИ — без значков`, async () => {
      const s = scenState(id, 'after.tsg');
      const { f, v } = await frameOf(s);
      const r = compareRgba(f, png(join(scenDir(id), 'after.png')), undefined, CURSOR);
      expect(r.matched, `первое расхождение ${JSON.stringify(r.firstDiff)}`).toBe(r.total);
      // состав из сохранения эталона: у своих — значки по составу, у чужих — нет
      const u = s.save.game.realm.realmUnits.items;
      expect(v.units.map(x => x.marks)).toEqual(u.map(x => (x.fields[4] === 0 ? unitMarks(x.men) : []))); // число: племя игрока Prophecy
      expect(new Set(v.units.flatMap(x => x.marks ?? []))).toEqual(new Set([1, 2, 3])); // число: h, l, s
      expect(u.some(x => flat(x.men).some(m => m.casteField === CASTES.indexOf('LamaDriver')))).toBe(true); // погонщик — без своего значка
      // без значков (как было до этапа 34) кадр расходится — тест ловит возврат
      const { res } = await shellRes();
      const g = createFrame();
      paintRealm(g, res, { ...v, units: v.units.map(x => ({ ...x, marks: [] })) });
      const r0 = compareRgba(g, png(join(scenDir(id), 'after.png')), undefined, CURSOR);
      expect(r0.matched).toBeLessThan(r0.total);
    });
  }
  it('выделенный отряд (trade-s5-days, unit-click1): select.raw под фигуркой — карта совпала целиком; без выделения — нет', async () => {
    const ref = png(join(workDir(), '14-panels/frames/trade-s5-days/unit-click1.png'));
    const area = { x: 0, y: 30, w: 800, h: 520 }; // число: карта (верхняя полоса — дата после щелчка другая)
    const s = catalogState('s5-days');
    const on = compareRgba((await frameOf(s, [0])).f, ref, area, CURSOR);
    expect(on.matched, `первое расхождение ${JSON.stringify(on.firstDiff)}`).toBe(on.total);
    const off = compareRgba((await frameOf(s, [])).f, ref, area, CURSOR);
    expect(off.matched).toBeLessThan(off.total);
  });
});

describe('состояния воспроизведения (states/built/realm-marks.ts) — каталог и лаборатория (view=realm)', () => {
  const src: StateSource = {
    files: diskFiles(), async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
  };
  const cat = buildCatalog(readOracleDescs());
  it('все в каталоге', () => {
    for (const b of REALM_MARK_STATES) expect(BUILT_STATES).toContain(b);
    expect(REALM_MARK_STATES.map(b => b.id)).toEqual(MARK_UNITS.map(u => u.id));
  });
  it.each(MARK_UNITS.map(u => [u.id, u.marks] as const))('%s: свой отряд у 25, значки %j; кадр лаборатории — пиксели значков на месте', async (id, marks) => {
    const s = await cat.find(e => e.id === `built/${id}`)!.load(src);
    const own = s.save.game.realm.realmUnits.items.map((u, i) => ({ u, i })).filter(x => x.u.fields[4] === 0); // число: племя игрока
    expect(own).toHaveLength(1);
    const { v } = await frameOf(s);
    expect(v.units[own[0].i].marks).toEqual(marks);
    const { res } = await shellRes();
    const f = await stateLabFrame(src.files, 'realm', s);
    const o = mapOrigin(res), u = own[0].u;
    for (const k of marks) {
      const im = res.image(UNIT_MARKS[k].img);
      let ok = 0, all = 0;
      for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) {
        const c = im.pixels[y * im.width + x];
        if (!c) continue;
        all++;
        // значок k — поверх фигурки, но под следующими значками: свои пиксели могут закрыть только значки с номером больше
        if (f.px[(o.y + u.fields[11] - UNIT_HOTSPOT.y + y) * f.width + o.x + u.fields[10] - UNIT_HOTSPOT.x + x] === im.pal[c]) ok++;
      }
      expect(ok, `значок ${k}`).toBeGreaterThan(all / 2);
    }
  }, 120_000);
});
