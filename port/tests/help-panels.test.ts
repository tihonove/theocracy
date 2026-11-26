// Этап 24, кусок В2: подсказки под курсором на панелях провинции против памяти эталона. Записи —
// stages/24-ui-tails/src/help_panels.py (work/24-ui-tails/help-panels/<сцена>.json): в сцене набора этапа 14 курсор обходит
// сетку точек боковой панели (шаг 12), для каждой — строка полосы +0x78 (GetHelpText фокуса). Порт: то же состояние
// (сохранение набора, выделенная постройка / сетка построек) → provinceHelp в той же точке. Расхождения — по сценам,
// записанное число (out/scenarios.md, кусок В2); THEO_HELP_LOG=1 — таблица «эталон → порт» с рамками точек.
import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { workDir } from './lib/data.ts';
import { BLD_SETS } from './lib/bld-sets.ts';
import { panelCtx } from './lib/panel-frames.ts';
import { loadSave } from './lib/province-frames.ts';
import { provinceHelp } from '../src/app/hover-help.ts';
import { economyPanelValues } from '../src/app/economy-panels.ts';
import { magicPanelValues } from '../src/app/magic-values.ts';
import { screenFiles, screenFromState } from '../src/view/province/index.ts';
import { sidePanels, type SideChild } from '../src/view/panels/index.ts';
import { defaultParams, loadGame, menOf, type Man } from '../src/core/index.ts';
import { itemNameKey } from '../src/view/panels/province/man-extra.ts';
import { gameFile } from './lib/data.ts';
import { picks } from './lib/a5-picks.ts';

const DIR = join(workDir(), '24-ui-tails/help-panels');
interface Scan { scene: string; set: string; building?: number; build?: number; selection?: string; points: [number, number, string | null][] }
const scans = (): Scan[] => (existsSync(DIR) ? readdirSync(DIR).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(join(DIR, f), 'utf8')) as Scan) : []);

/** Записанные расхождения по сцене (точек); нет записи — 0. */
export const HELP_MISMATCH: Readonly<Record<string, number>> = { // число: out/scenarios.md, кусок В2
  // Small Hospital: значок icon0 (+0x5c8, HIcon1) у эталона даёт строку только ниже верхней строки картинки (y = 30 + 0x89 + 1 —
  // «NULL», ниже — HIcon); у порта прямоугольник картинки с y 0x89 ❓ (то же у Hosp2/HIcon3 a4-s3: строка с y 180, не 168)
  'bld-a4-s6-bld-889': 2,
  'bld-a4-s3-bld-889': 2, // то же у Medium-size Hospital (HIcon3)
  // этап 31, кусок А: жрец (кнопки заклинаний «%s - %d mana - %s») и Comm1 с предметами (MI_*, портрет) — 0 (было 56 и 44)
};

/** Этап 31, кусок А: имя последнего вызова FUN_080c6810 (общий буфер подсказки портрета, app/charinfo.ts) в сцене — из рецепта
 *  сцены: a5_items (stages/14-panels/src/frames_province.py) подбирает два предмета правым щелчком, курсор последним стоит на
 *  втором (cMitemObj, vslot44 — имя предмета); затем выделение не меняется — портрет Comm1 несёт имя второго предмета. */
const CHARINFO: Readonly<Record<string, (m: Man) => string>> = {
  'a5-new-items': m => itemNameKey(m.items[1]!.type), // число: второй подобранный предмет (слот 1)
};

/** Сравнить одну сцену: точки, где строка порта ≠ строке эталона (null и «NULL» — одно и то же для полосы? нет: разные указатели). */
async function compare(s: Scan): Promise<{ bad: number; table: string[] }> {
  if (s.set === 'provexit') return compareExit(s);
  const set = BLD_SETS.find(x => x.id === s.set);
  const a5 = s.set === 'a5-new';
  if (!set && !a5) return { bad: 0, table: [`${s.scene}: набор ${s.set} порт не воспроизводит`] };
  // a5-new — сохранение конца прогона этапа 14 (люди из консоли), выделение — по признакам (picks теста кадров А5)
  const state = a5 ? loadSave('14-panels/frames/a5-new/save.tsg') : loadSave(set!.save);
  const params = defaultParams();
  const child: SideChild = a5 ? 'men' : s.build !== undefined ? 'build' : 'bld';
  const sel = a5 ? picks(state)[s.selection!] ?? [] : [];
  const c = await panelCtx(state, { selectedBuilding: s.building ?? null, buildPage: s.build ?? 0, selectedMen: sel, menSliderGone: a5 || undefined });
  c.values = { ...economyPanelValues(params), ...magicPanelValues(params) };
  const ci = CHARINFO[s.scene];
  if (ci) { const m = menOf(state.save.game.realm.provinces.items[c.province]!.men[0]!).find(x => x.index === sel[0])!; c.values['man.charinfoName'] = () => ci(m); }
  const sc = screenFromState(state, c.province);
  await c.res.load(screenFiles(sc.province));
  const hs = { province: sc.province, view: sc.view, viewId: sc.viewId, panel: true, people: sc.people, mana: sc.top.mana };
  const side = { side: { open: true, child }, ctx: c, panels: sidePanels(params) };
  const groups = new Map<string, { n: number; x0: number; y0: number; x1: number; y1: number }>();
  let bad = 0;
  for (const [x, y, ref] of s.points) {
    const got = provinceHelp(c.res, hs, side, { x, y })?.text ?? null;
    if (got === ref) continue;
    bad++;
    const k = `«${ref}» ← порт «${got}»`, g = groups.get(k) ?? { n: 0, x0: x, y0: y, x1: x, y1: y };
    g.n++; g.x0 = Math.min(g.x0, x); g.y0 = Math.min(g.y0, y); g.x1 = Math.max(g.x1, x); g.y1 = Math.max(g.y1, y);
    groups.set(k, g);
  }
  return { bad, table: [...groups].map(([k, g]) => `  ${k}: ${g.n} точ. (${g.x0},${g.y0})…(${g.x1},${g.y1})`) };
}

/** Окно выхода из провинции с выключенной Emulate (help_panels.py provexit: новая партия, консоль man cortes 6 3, Escape). */
async function compareExit(s: Scan): Promise<{ bad: number; table: string[] }> {
  const { provExitPanel, exitFiles } = await import('../src/view/panels/windows/index.ts');
  const { windowCtx } = await import('../src/app/panels/windows.ts');
  const state = loadGame(gameFile('data/campaign/init.dat'));
  const c = await panelCtx(state);
  await c.res.load(exitFiles());
  const sc = screenFromState(state, c.province);
  const hs = { province: sc.province, view: sc.view, viewId: sc.viewId, panel: sc.panel, people: sc.people, mana: sc.top.mana };
  const panel = provExitPanel(true), ctx = windowCtx(c.res);
  const groups = new Map<string, number>();
  let bad = 0;
  for (const [x, y, ref] of s.points) {
    const got = provinceHelp(c.res, hs, null, { x, y }, { panel, ctx })?.text ?? null;
    if (got === ref) continue;
    bad++;
    const k = `«${ref}» ← порт «${got}»`;
    groups.set(k, (groups.get(k) ?? 0) + 1);
  }
  return { bad, table: [...groups].map(([k, n]) => `  ${k}: ${n} точ.`) };
}

describe('подсказки панелей провинции против памяти эталона (help_panels.py)', () => {
  const all = scans();
  it.skipIf(all.length > 0)('нет записей — пропуск (python3 -I stages/24-ui-tails/src/help_panels.py scan)', () => undefined);
  for (const s of all) {
    it(`${s.scene}: строка полосы в каждой точке = эталону (записанные расхождения — ${HELP_MISMATCH[s.scene] ?? 0})`, async () => {
      const r = await compare(s);
      if (process.env.THEO_HELP_LOG) console.log(`${s.scene}: ${r.bad}/${s.points.length}\n${r.table.join('\n')}`);
      expect(r.bad, r.table.join('\n')).toBe(HELP_MISMATCH[s.scene] ?? 0);
    }, 120_000);
  }
});

// Кадры полосы (help_panels.py frames, точки src/help_panels_frames.json): курсор на элементе панели — полоса 100 % при
// строке +0x78 из памяти и одном из +0x84 между метками до/после снимка (как tests/help-frames.test.ts).
const FR = join(DIR, 'frames');
interface FrameShot { png: string; scene: string; at: [number, number]; letter?: boolean; before: { help?: string | null; same?: number; msgs?: unknown[] }; after: { same?: number } }
describe('подсказки панелей: кадры полосы эталона (help_panels.py frames)', () => {
  const idx = join(FR, 'index.json');
  it.skipIf(!existsSync(idx))('нижняя полоса — 100 % на каждом кадре; строки разные (не меньше 6 панелей)', async () => {
    const { decodePng } = await import('@loaders/node/pngread.ts');
    const { msgBarEmpty, msgBarHover, msgBarTick, paintMsgBar } = await import('../src/app/msgbar.ts');
    const { msgBarLabFrame } = await import('../src/app/msgbar-lab.ts');
    const { diffArea } = await import('./lib/panel-frames.ts');
    const { diskFiles } = await import('../src/platform/node/disk.ts');
    const { AppSession } = await import('../src/app/session.ts');
    const { LOCALE_SDB } = await import('../src/view/index.ts');
    const { msgBarFiles } = await import('../src/view/province/index.ts');
    const files = diskFiles(), app = await AppSession.open(files);
    await app.res.load([LOCALE_SDB, ...msgBarFiles()]);
    const base = await msgBarLabFrame(files, loadGame(gameFile('data/campaign/init.dat')), {}, msgBarEmpty());
    const BAR = { x: 0, y: 0x240, w: 800, h: 24 }; // число: cVOProvMsgBar (0, 0x240), 800×24
    const shots = JSON.parse(readFileSync(idx, 'utf8')) as FrameShot[];
    const out: string[] = [], scenes = new Set<string>();
    for (const x of shots) {
      // окно выхода с людьми Кортеса: у эталона в полосе кнопка письма (cVOLetterButton — пришло письмо): текст сдвинут на
      // 0xaf вместо 0x96 (Paint 0x818e4f0) — писем в провинции порт не моделирует; строка — ✅ память и глазами
      if (x.letter) { expect(x.before.help).toBe('You must complete the mission!'); scenes.add(x.scene); continue; }
      const b = readFileSync(join(FR, x.png)), ref = decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
      const raw = x.before.help ?? null, text = raw === 'NULL' ? null : raw; // «NULL» — фон: полоса пустая
      const lo = Math.min(x.before.same ?? 0, x.after.same ?? 0), hi = Math.max(x.before.same ?? 0, x.after.same ?? 0);
      let hit: number | null = null;
      for (let s = (x.after.same ?? 0) < (x.before.same ?? 0) ? 0 : lo; s <= hi && hit === null; s++) {
        const f = { ...base, px: new Uint16Array(base.px) };
        const bar = { ...msgBarTick(msgBarHover(msgBarEmpty(), text ? { id: text, text } : null, true)), same: s };
        paintMsgBar(f, app.res, bar);
        if (diffArea(f, ref, BAR).residual === 0) hit = s;
      }
      out.push(`${x.png}: «${text}» +0x84 ${hit ?? 'нет'}`);
      expect(hit, out.join('\n')).not.toBeNull();
      if (text) scenes.add(x.scene);
    }
    if (process.env.THEO_HELP_LOG) console.log(out.join('\n'));
    expect(scenes.size).toBeGreaterThanOrEqual(6); // число: панелей с кадром (критерий 3, кусок В2)
  }, 300_000);
});
