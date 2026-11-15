// Особые постройки и пирамиды против кадров эталона (этап 16, кусок А; критерий 3). Кадры — stages/16-panels-rest/src/
// frames_special.py (work/16-panels-rest/a/frames/<набор>/<кадр>.png, манифест out/manifest-frames-a.sha256). Сверяется
// боковая панель (640, 30, 160×546) целиком, числа правил — настоящими источниками (экономика + магия, как в игре с
// `economy=original,magic=original`); на кадрах с наведённым курсором — маска на курсор (40×40 от точки). Остаток — 0.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { defaultParams, loadGame, type GameState } from '../src/core/index.ts';
import { workDir } from './lib/data.ts';
import { diffArea, dump, panelCtx, SIDE_AREA, sideFrame } from './lib/panel-frames.ts';
import { economyPanelValues } from '../src/app/economy-panels.ts';
import { magicPanelValues } from '../src/app/magic-values.ts';
import { ceremonyHelpText, type PanelCtx, type PanelUi } from '../src/view/panels/index.ts';
import { frameToRgba, type Rect } from '../src/view/index.ts';

const W = join(workDir(), '16-panels-rest/a');
const BASE_MANA = join(workDir(), '9-magic/mana/start.tsg');
const X = join(W, 'saves/a-pyr/X.tsg'), AFTER = join(W, 'frames/a-pyr/after.tsg');
const TENT_SAVE = join(workDir(), '10-realm/scenarios/m4-w-22-enter/after-enter.tsg');
const MOON = 714, SUN = 629, SCROLL = 818, MONSTA = 879, TENT = 629; // число: Building.index в сохранениях (frames_special.py)
const CURSOR = 40; // число: маска курсора 40×40 от точки наведения

const load = (f: string): GameState => { const b = readFileSync(f); return loadGame(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };
const png = (f: string) => { const b = readFileSync(f); return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };
const at = (x: number, y: number): Rect => ({ x, y, w: CURSOR, h: CURSOR });

export interface SpecialCase {
  set: string; frame: string; save: string; bld: number; ui?: Partial<PanelUi>;
  /** Провинция (нет — 25). */
  prov?: number;
  /** Правка состояния под кадр (команда, исполненная эталоном между сохранением и кадром). */
  edit?: (s: GameState) => void;
  cursor?: Rect;
  /** Подсказка полосы (cVOProvMsgBar) на кадре — текст кнопки под курсором (button.help). */
  help?: string;
}
/** Палатка: внутри первые n из 5 мечников сохранения (эталон: при входе выходят; рамка → правый щелчок — входят; «выгнать»). */
const tentMen = (n: number) => (s: GameState) => { const b = s.save.game.realm.provinces.items[22]!.buildings.find(x => x.index === TENT)!; b.workers = b.workers.slice(0, n); };
const educate = (n: number) => (s: GameState) => { s.save.game.realm.provinces.items[25]!.buildings.find(b => b.index === MOON)!.school!.educateCount = n; };

export const SPECIAL_CASES: SpecialCase[] = [
  { set: 'a-pyr-empty', frame: 'pyr-empty', save: BASE_MANA, bld: MOON },
  { set: 'a-pyr-empty', frame: 'pyr-empty-hint', save: BASE_MANA, bld: MOON, cursor: at(708, 473), help: 'No appropriate priest in the building' },
  { set: 'a-pyr-empty', frame: 'sun-empty', save: BASE_MANA, bld: SUN },
  { set: 'a-pyr', frame: 'scroll', save: X, bld: SCROLL },
  { set: 'a-pyr', frame: 'monsta', save: X, bld: MONSTA },
  { set: 'a-pyr', frame: 'pyr-in', save: X, bld: MOON },
  { set: 'a-pyr', frame: 'pyr-in-hint', save: X, bld: MOON, cursor: at(708, 473), help: 'No appropriate priest in the building' },
  { set: 'a-pyr', frame: 'pyr-edu2', save: X, bld: MOON, edit: educate(2) },
  { set: 'a-pyr', frame: 'pyr-edu1', save: X, bld: MOON, edit: educate(1) },
  { set: 'a-pyr', frame: 'men-open', save: X, bld: MOON, ui: { bldMenPage: 0 } },
  { set: 'a-pyr', frame: 'men-back-hint', save: X, bld: MOON, ui: { bldMenPage: 0, focus: 'bld-men-back' }, cursor: at(740, 541), help: 'Back to the building info' },
  { set: 'a-pyr', frame: 'men-out1', save: X, bld: MOON, ui: { bldMenPage: 0 } },
  { set: 'a-pyr', frame: 'men-out0', save: AFTER, bld: MOON, ui: { bldMenPage: 0 } },
  { set: 'a-pyr', frame: 'pyr-back', save: AFTER, bld: MOON },
  { set: 'a-pyr', frame: 'scroll-after', save: AFTER, bld: SCROLL },
  { set: 'a-pyr', frame: 'monsta-after', save: AFTER, bld: MONSTA },
  { set: 'a-tent', frame: 'tent-empty', save: TENT_SAVE, bld: TENT, prov: 22, edit: tentMen(0) },
  { set: 'a-tent', frame: 'tent-in', save: TENT_SAVE, bld: TENT, prov: 22 },
  { set: 'a-tent', frame: 'tent-out1', save: TENT_SAVE, bld: TENT, prov: 22, edit: tentMen(4) },
  { set: 'a-tent', frame: 'tent-all-out', save: TENT_SAVE, bld: TENT, prov: 22, edit: tentMen(0) },
];

/** Остатки (пикс.) по «набор/кадр»; нет записи — 0. Все — один человек: лунный жрец №320 в сохранении a-pyr стоит в списке
 *  постройки (+0x94, building = 714), но не назначен (workBuilding нет); эталон при входе в провинцию его выпускает (на кадрах
 *  MIB «0» жрецов, в cVOBldMen только рабы, в шапке 6) — движение людей (правила этапов 7–8; то же, что «n(m)» этапа 15).
 *  Порт рисует сохранение как есть. Проверка ниже: без неназначенного в списке — 0. */
const RESIDUAL: Readonly<Record<string, number>> = { // число: записанные остатки (out/scenarios.md, раздел А)
  'a-pyr/pyr-in': 50, 'a-pyr/pyr-in-hint': 50, 'a-pyr/pyr-edu2': 50, 'a-pyr/pyr-edu1': 50, // MIB: «1» жрецов вместо «0»
  'a-pyr/men-open': 1979, 'a-pyr/men-back-hint': 1979, 'a-pyr/men-out1': 1979, // cVOBldMen: лишнее место жреца
};
/** Неназначенные люди выходят из постройки (то, что делает эталон при входе в провинцию). */
const ejectUnassigned = (s: GameState) => {
  const p = s.save.game.realm.provinces.items[25]!, b = p.buildings.find(x => x.index === MOON)!;
  const men = new Map(p.men.flatMap(l => [...l.singles, ...l.groups.flatMap(g => [g.leader, ...g.members])]).map(m => [m.index, m]));
  b.workers = b.workers.filter(i => men.get(i)?.workBuilding === MOON);
};

export async function specialCtx(k: SpecialCase): Promise<PanelCtx> {
  const state = load(k.save);
  k.edit?.(state);
  const c0 = await panelCtx(state, { selectedBuilding: k.bld, ...k.ui });
  const c: PanelCtx = { ...c0, province: k.prov ?? c0.province };
  const P = c.params ?? defaultParams();
  c.values = { ...economyPanelValues(P), ...magicPanelValues(P) };
  return c;
}

describe('особые постройки и пирамиды против кадров эталона (этап 16, А)', () => {
  for (const k of SPECIAL_CASES) {
    const ref = join(W, 'frames', k.set, `${k.frame}.png`);
    it.runIf(existsSync(ref) && existsSync(k.save))(`${k.set}/${k.frame}`, async () => {
      const c = await specialCtx(k);
      const f = await sideFrame(c, { open: true, child: 'bld' });
      dump(`a16-${k.set}-${k.frame}`, f);
      const d = diffArea(f, png(ref), SIDE_AREA, k.cursor ? [k.cursor] : []);
      console.log(`${k.set}/${k.frame}: ${d.matched}/${d.total}, маски ${d.masked}, остаток ${d.residual} ${JSON.stringify(d.box)}`);
      expect(d.residual).toBe(RESIDUAL[`${k.set}/${k.frame}`] ?? 0);
      let hc = c;
      if (RESIDUAL[`${k.set}/${k.frame}`]) {
        const k2: SpecialCase = { ...k, edit: st => { k.edit?.(st); ejectUnassigned(st); } };
        hc = await specialCtx(k2);
        const f2 = await sideFrame(hc, { open: true, child: 'bld' });
        expect(diffArea(f2, png(ref), SIDE_AREA, k.cursor ? [k.cursor] : []).residual, 'без неназначенного жреца — 100 %').toBe(0);
      }
      if (k.help) {
        const id = k.ui?.focus ?? 'bld-ceremony';
        const { BLD_PANEL } = await import('../src/view/panels/index.ts');
        const b = BLD_PANEL.elements(hc).find(e => e.kind === 'button' && e.id === id);
        expect(b && b.kind === 'button' ? b.help?.(hc)?.trim() : null).toBe(k.help.trim());
      }
    });
  }
});

export { ceremonyHelpText };

/** Scroll / Monsta: от чего панель зависит по коду (cVOBldScroll 0x80f4f80 / cVOBldMonsta 0x80f4fd0 — vslot1/vslot2 пустые,
 *  vslot6 — cVOBldSuper::vslot6 0x80e41e0): шапка (тип, готовность, племя — одни и те же у готовой своей постройки) и кнопки
 *  базы — tkhg, если непустые слоты +0x94; emp — только у пирамиды (vtable+0xb8); dem — никогда (vslot48 +0xc8 = 1).
 *  Человек в готовой Scroll / Monsta у оригинала не держится: cMan::Process (0x80a1838) зовёт FUN_081b4140 → у своей готовой
 *  постройки vslot11 (+0x34), у cBld_Scroll 0x82e7b50 / cBld_Monsta 0x82943f0 — 0 → FUN_080a8b60 (userCmd 5 «выйти»).
 *  Второе различимое состояние — с людьми — эталоном не снять; сверяем составной кадр: кадр эталона пустой постройки вне
 *  кнопки tkhg + кнопка tkhg с кадра эталона палатки с людьми (`a-tent/tent-in`: та же cVOBldSuper::vslot6, то же место). */
describe('Scroll / Monsta с человеком внутри — составной кадр эталона (кнопка tkhg с палатки)', () => {
  const tentIn = join(W, 'frames/a-tent/tent-in.png');
  for (const [frame, bld] of [['scroll', SCROLL], ['monsta', MONSTA]] as const) {
    const ref = join(W, 'frames/a-pyr', `${frame}.png`);
    it.runIf(existsSync(ref) && existsSync(tentIn) && existsSync(X))(`${frame}: с человеком — вне tkhg = a-pyr/${frame}, tkhg = a-tent/tent-in; без — разница только в tkhg`, async () => {
      const k: SpecialCase = { set: 'a-pyr', frame, save: X, bld };
      const with1: SpecialCase = { ...k, edit: s => { s.save.game.realm.provinces.items[25]!.buildings.find(b => b.index === bld)!.workers.push(320); } }; // число: человек №320 сохранения a-pyr
      const c0 = await specialCtx(k), c1 = await specialCtx(with1);
      const f0 = await sideFrame(c0, { open: true, child: 'bld' }), f1 = await sideFrame(c1, { open: true, child: 'bld' });
      dump(`a16-${frame}-men`, f1);
      const { BASE } = await import('../src/view/panels/province/bld-common.ts');
      const im = c1.res.image(BASE.tkhg.img);
      const tk: Rect = { x: SIDE_AREA.x + BASE.tkhg.x, y: SIDE_AREA.y + BASE.tkhg.y, w: im.width, h: im.height };
      // порт: с человеком и без — разница только внутри кнопки tkhg, и она есть
      const r0 = { width: f0.width, rgba: new Uint8Array(frameToRgba(f0)) };
      expect(diffArea(f1, r0, SIDE_AREA, [tk]).residual, 'вне tkhg кадр не меняется').toBe(0);
      expect(diffArea(f1, r0, tk).residual, 'tkhg появилась').toBeGreaterThan(0);
      // составной эталон
      const a = png(ref), t = png(tentIn), comp = new Uint8Array(a.rgba);
      for (let y = tk.y; y < tk.y + tk.h; y++) for (let x = tk.x; x < tk.x + tk.w; x++) { const i = (y * a.width + x) * 4; comp.set(t.rgba.subarray(i, i + 4), i); } // число: RGBA
      const d = diffArea(f1, { width: a.width, rgba: comp }, SIDE_AREA);
      console.log(`${frame}+человек: ${d.matched}/${d.total} (tkhg ${tk.w}×${tk.h})`);
      expect(d.residual).toBe(0);
    });
  }
});

describe('манифест кадров куска А (out/manifest-frames-a.sha256)', () => {
  it('каждый файл под манифестом совпадает по sha256; все кадры и сохранения тестов — под ним', async () => {
    const { createHash } = await import('node:crypto');
    const { repoRoot } = await import('../src/platform/node/gamedir.ts');
    const rows = readFileSync(join(repoRoot, 'stages/16-panels-rest/out/manifest-frames-a.sha256'), 'utf8').trim().split('\n').map(l => l.split(/\s+/));
    const listed = new Map(rows.map(([h, p]) => [p!, h!]));
    for (const [p, h] of listed) {
      const f = join(workDir(), p);
      if (existsSync(f)) expect(createHash('sha256').update(readFileSync(f)).digest('hex'), p).toBe(h);
    }
    const rel = (f: string) => f.slice(workDir().length + 1);
    for (const k of SPECIAL_CASES) {
      expect(listed.has(rel(k.save)), k.save).toBe(true);
      expect(listed.has(rel(join(W, 'frames', k.set, `${k.frame}.png`))), `${k.set}/${k.frame}`).toBe(true);
    }
  });
});
