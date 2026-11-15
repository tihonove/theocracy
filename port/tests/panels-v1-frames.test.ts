// Этап 16, кусок В1: хвосты ввода провинции против кадров эталона (stages/16-panels-rest/src/v1_frames.py, кадры —
// work/16-panels-rest/v1/frames/<набор>/<кадр>.png, манифест — stages/16-panels-rest/out/manifest-frames-v1.sha256).
// Состояние порта — after.tsg набора v1-new (сохранение в конце прогона) с правкой полей, названных в тесте.
import { describe, expect, it } from 'vitest';
import { loadGame, saveGame, type GameState, type Province } from '../src/core/index.ts';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { manAt, mapWindow, peopleOnScreen, screenFiles, screenFromState } from '../src/view/province/index.ts';
import { provRes } from './lib/province-frames.ts';
import { infoValueRects, JOB_WIN, paintPanel, storageFiles, storagePanel, storageUiOf, type PanelUi } from '../src/view/panels/index.ts';
import { blendAdd, blit, createFrame, frameToRgba, rgb565, type Frame, type Rect } from '../src/view/index.ts';
import { paintProvincePointer, pointerAnimFrame, pointerAnimIdle, pointerAnimTick, pointerFiles, POINTER_TIMER_US, type PointerAnim, type ProvPointer } from '../src/app/panels/cursors.ts';
import { shellRes } from './lib/shell-frames.ts';
import { exitFiles } from '../src/view/panels/windows/index.ts';
import { paintWindows, windowStack, type WindowsState } from '../src/app/panels/windows.ts';
import { LIMIT_FOCUS } from '../src/app/panels/input.ts';
import { jobLockAt, jobLockIdle, type JobLockUi } from '../src/app/panels/job-lock.ts';
import { workDir } from './lib/data.ts';
import { diffArea, dump, infoFrame, panelCtx, PROVINCE, SIDE_AREA, sideFrame } from './lib/panel-frames.ts';
import { menSliderStep, panelsIdle, panelUi } from '../src/app/panels/input.ts';
import { AppSession } from '../src/app/session.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';

import { V1, v1After, v1Frame, v1Has } from './lib/v1.ts';
const prov = (st: GameState): Province => st.save.game.realm.provinces.items[PROVINCE]!;

const BAR: Rect = { x: 0x9a, y: 0x241, w: 0x1e6, h: 0x16 }; // число: бегущая строка нижней полосы (как panels-a5-frames)
const CURSOR: Rect = { x: 684, y: 574, w: 64, h: 26 }; // число: курсор на нижней полосе (PARK сценария)
const FULL: Rect = { x: 0, y: 0, w: 800, h: 600 }; // число: экран
const slider = (k: number) => ({ x: JOB_WIN.x + 50, y: JOB_WIN.y + k * JOB_WIN.dy + 6 }); // число: точка правого щелчка (v1_frames.py SLIDER)

describe.runIf(v1Has('v1-new'))('замок работы окна наместника против кадров v1-new (cVOJobWindow::Notify 0x8084370)', () => {
  // сцена: правый щелчок по ползункам 0, 1, 2, 3 (на 3-м незапертой остаётся одна — работа 8 запирается сама), снова по 3
  const steps: [string, number | null][] = [['gov-on', null], ['lock-0', 0], ['lock-1', 1], ['lock-2', 2], ['lock-auto', 3], ['lock-undo', 3], ['lock-drag', null]];
  it('замки на кадрах = порт (вид +0x10c — Alfa бегунка), Job.flag после сцены = сохранению эталона', async () => {
    const st = v1After(), p = prov(st);
    const want = p.jobs.map(j => [j.type, j.flag]);
    for (const j of p.jobs) j.flag = false; // до сцены замков нет (наместник только что включён)
    let ui: JobLockUi = jobLockIdle();
    for (const [frame, k] of steps) {
      if (k !== null) {
        const c = await panelCtx(st, { jobLocked: ui.shown });
        const r = jobLockAt(c, ui, slider(k).x, slider(k).y);
        expect(r, frame).not.toBeNull();
        ui = r!.ui;
        for (const t of (r!.command as { jobs: number[] }).jobs) { const j = p.jobs.find(x => x.type === t)!; j.flag = !j.flag; } // исполнитель — экономика
      }
      const c = await panelCtx(st, { jobLocked: ui.shown } as Partial<PanelUi>);
      const f = infoFrame(c);
      dump(`v1-${frame}`, f);
      const d = diffArea(f, v1Frame('v1-new', frame), FULL, [...infoValueRects(c).map(v => v.rect), BAR, CURSOR]);
      console.log(`v1-new/${frame}: ${d.matched}/${d.total}, остаток ${d.residual} ${JSON.stringify(d.box)} замки ${ui.shown}`);
      expect(d.residual, frame).toBe(0);
    }
    expect(p.jobs.map(j => [j.type, j.flag])).toEqual(want);
  });
});

/** Фон — кадр эталона (под окном живёт провинция), поверх — окна порта (как panels-bld-frames). */
function frameOf(ref: { width: number; height: number; rgba: Uint8Array }): Frame {
  const f = createFrame();
  for (let i = 0; i < f.px.length; i++) f.px[i] = rgb565(ref.rgba[i * 4], ref.rgba[i * 4 + 1], ref.rgba[i * 4 + 2]); // число: RGBA
  return f;
}

describe.runIf(v1Has('v1-new'))('окно «понизить» против кадров v1-new (cVOSelectedMan / cVOSelectedMen::Notify, сообщение 0xe)', () => {
  for (const [frame, kind, after] of [['demote-win', 'demote', 'demote-no'], ['demote2-win', 'demote2', 'demote2-no']] as const) {
    it(`${frame}: окно ${kind === 'demote' ? 'BLDTEXT_DemoteConfirm' : 'BLDTEXT_DemoteConfirm2'} по центру — 100 % прямоугольника; после No окна нет`, async () => {
      const c = await panelCtx(v1After());
      await c.res.load(exitFiles());
      const w: WindowsState = { confirm: { kind, command: { type: 'menOrder', tribe: 0, province: PROVINCE, men: [], order: 'demote', code: 0x24 } } }; // число: труба 0x24
      const ref = v1Frame('v1-new', frame), f = frameOf(ref);
      paintWindows(f, w, c.res, null, null);
      const rect = windowStack(w).at(-1)!.rect;
      const d = diffArea(f, ref, rect);
      console.log(`v1-new/${frame}: ${d.matched}/${d.total}, остаток ${d.residual} ${JSON.stringify(d.box)}`);
      expect(d.residual).toBe(0);
      expect(diffArea(f, v1Frame('v1-new', after), rect).residual).toBeGreaterThan(1000); // число: окна на кадре после No нет
    });
  }
});

describe.runIf(v1Has('v1-new'))('Storage Limit из Province Info провинции против кадров v1-new (кнопка Limit, 0x801 → FUN_081ac4b0)', () => {
  for (const [frame, up] of [['limit', 0], ['limit-up', 1]] as const) {
    it(`${frame}: Province Info + Storage Limit (▲ строки 0: ${up ? 'после двух щелчков' : 'нет'}) — весь экран вне полей правил`, async () => {
      const st = v1After();
      const u = storageUiOf(st, PROVINCE);
      // лимит строки 0: до сцены — 100 (как остальные строки); два щелчка ▲ (click сценария держит кнопку 50 мс — автоповтор
      // cVOValueBox vslot2 0x8080740) дали 110 = сохранение после Ok (исполнитель setStoreLimit — Realm, этап 10)
      expect(prov(st).storageLimit.slice(0, 6)).toEqual([110, 100, 100, 100, 100, 100]); // число: кадры limit / limit-up
      u.limits[0] = up ? 110 : 100; // число: то же
      const c = await panelCtx(st, { jobLocked: [0, 1, 2], focus: LIMIT_FOCUS }); // замки сцены lock-*; Limit — в фокусе (застыл под окном)
      await c.res.load(storageFiles());
      const f = infoFrame(c);
      paintPanel(f, storagePanel(u), c);
      dump(`v1-${frame}`, f);
      const d = diffArea(f, v1Frame('v1-new', frame), FULL, [...infoValueRects(c).map(v => v.rect), BAR, CURSOR]);
      console.log(`v1-new/${frame}: ${d.matched}/${d.total}, остаток ${d.residual} ${JSON.stringify(d.box)} лимит ${u.limits[0]}`);
      expect(d.residual).toBe(0);
    });
  }
});

// ---------------------------------------------------------------- указатели: непрозрачные пиксели спрайта в точке мыши
/** Пиксели указателя `kind` в (x, y), как его рисует порт (paintProvincePointer; anim — анимация таймера cSprABitmap, нет —
 *  кадр 0); вторая картинка spellcast — сложением с фоном, её пиксели не сверяются. */
export async function pointerResidual(set: string, frame: string, kind: ProvPointer, x: number, y: number, anim?: PointerAnim): Promise<{ n: number; bad: number }> {
  const { res } = await shellRes();
  await res.load(pointerFiles());
  const f = createFrame(); f.px.fill(1);
  paintProvincePointer(f, res, kind, x, y, 0, anim);
  const add = createFrame(); add.px.fill(0);
  if (kind === 'spellcast') {
    const a = res.sprite('data/pointer/spellcast_add.spn'), fa = a.sprite.frames[pointerAnimFrame(anim, kind, a.sprite.frames.length)]!;
    blit(add, fa, x + fa.x, y + fa.y, Uint16Array.from({ length: 256 }, () => 1), 'key');
  }
  const mine = frameToRgba(f), ref = v1Frame(set, frame);
  let n = 0, bad = 0;
  for (let k = 0; k < f.px.length; k++) {
    if (f.px[k] === 1 || add.px[k]) continue;
    n++;
    const i = k * 4; // число: RGBA
    if (mine[i] !== ref.rgba[i] || mine[i + 1] !== ref.rgba[i + 1] || mine[i + 2] !== ref.rgba[i + 2]) bad++;
  }
  return { n, bad };
}

/** Кадры указателей набора v1-new: имя, указатель, точка мыши (v1_frames.py). */
export const V1_POINTERS: [string, ProvPointer, number, number][] = [
  // после приказа патруля mouseState = 0: в (300, 350) клетка непроходима — no (не patrol) ✅
  ['cur-patrol3', 'no', 300, 350], ['cur-after-patrol', 'move2', 320, 360], ['cur-no2', 'no', 60, 50], // число: точки сценария
];
/** Анимация cSprABitmap — по таймеру cIntuition (0x21 мс, src/app/panels/cursors.ts): кадр +1 за 6 тиков, при смене указателя
 *  не сбрасывается. Снимок эталона — через `sleep 0.8` после `move` (hover() в v1_frames.py), но тиков до снимка запись не
 *  знает (настоящее время: задержка цикла игры до смены указателя, общий счётчик класса 0…5, время снимка). На всех трёх
 *  снимках с первым показом указателя (cur-patrol, cur-hp-spell2) — кадр 3, т. е. 18…23 тика (0,59…0,79 с); номинальные
 *  0,8 с = 24 тика дали бы кадр 4. Тест: порт с 18…23 тиками — 100 %; остатки кадра 0 и номинала — числом. */
export const SHOT_TICKS = [18, 19, 20, 21, 22, 23]; // число: тики таймера, при которых кадр анимации = 3 (снимки эталона)
export const NOMINAL_TICKS = Math.floor(800_000 / POINTER_TIMER_US); // число: sleep 0.8 с сценария → 24 тика
export const PATROL_RESIDUAL = 163; // число: кадр 0 (без анимации) — пикселей patrol.spn, не совпавших со снимком (из 625)
export const PATROL_NOMINAL_RESIDUAL = 155; // число: 24 тика → кадр 4 — не совпало (из 659)
export const PATROL_NEXT_TICKS = 30; // число: между cur-patrol и cur-patrol2 ≈ 1 с (shot + move + sleep 0.8): 5 шагов — полный круг из 5 кадров
const ticks = (kind: ProvPointer, n: number, a: PointerAnim = pointerAnimIdle()): PointerAnim => pointerAnimTick(a, kind, n * POINTER_TIMER_US);
/** Набор v1-cur (вход v1-hp): attack — выбран свой, под курсором чужой копейщик; lens — дальний вид → w1 (выбор точки). */
export const V1_CUR: [string, ProvPointer, number, number][] = [
  ['cur-attack2', 'attack', 400, 420], ['cur-lens2', 'lens', 250, 350], ['cur-lens3', 'lens', 500, 250], // число: точки сценария
];
describe.runIf(v1Has('v1-cur'))('указатели против кадров v1-cur: attack, lens — второе состояние', () => {
  for (const [frame, kind, x, y] of V1_CUR) {
    it(`${frame}: ${kind} в (${x}, ${y}) — 100 % непрозрачных пикселей`, async () => {
      const r = await pointerResidual('v1-cur', frame, kind, x, y);
      console.log(`v1-cur/${frame}: ${kind} ${r.n - r.bad}/${r.n}`);
      expect(r.n).toBeGreaterThan(50); // число: непрозрачных пикселей спрайта
      expect(r.bad).toBe(0);
    });
  }
});

describe.runIf(v1Has('v1-new'))('указатели против кадров v1-new: patrol (mouseState 1), no — второе состояние', () => {
  it(`cur-patrol, cur-patrol2: patrol.spn (5 кадров) — вывод порта с анимацией таймера: 18…23 тика — 100 %; кадр 0 — остаток ${PATROL_RESIDUAL}, номинал ${NOMINAL_TICKS} тика — ${PATROL_NOMINAL_RESIDUAL}`, async () => {
    const r0 = await pointerResidual('v1-new', 'cur-patrol', 'patrol', 400, 360);
    expect(r0.bad, 'кадр 0 (без анимации)').toBe(PATROL_RESIDUAL);
    const rn = await pointerResidual('v1-new', 'cur-patrol', 'patrol', 400, 360, ticks('patrol', NOMINAL_TICKS));
    expect(rn.bad, `номинал ${NOMINAL_TICKS} тика — кадр 4`).toBe(PATROL_NOMINAL_RESIDUAL);
    for (const t of SHOT_TICKS) {
      const a = ticks('patrol', t);
      expect(pointerAnimFrame(a, 'patrol', 5)).toBe(3); // число: кадров patrol.spn
      const r = await pointerResidual('v1-new', 'cur-patrol', 'patrol', 400, 360, a);
      expect(r.n).toBeGreaterThan(500); // число: непрозрачных пикселей кадра 3
      expect(r.bad, `${t} тиков`).toBe(0);
      // тот же указатель (кадр не сбрасывается) ещё ≈ 1 с: круг из 5 кадров — снова кадр 3
      const r2 = await pointerResidual('v1-new', 'cur-patrol2', 'patrol', 250, 300, ticks('patrol', PATROL_NEXT_TICKS, a));
      expect(r2.bad, `cur-patrol2 после ${t} + ${PATROL_NEXT_TICKS} тиков`).toBe(0);
    }
    console.log(`cur-patrol: кадр 0 — ${r0.n - r0.bad}/${r0.n}, номинал — ${rn.n - rn.bad}/${rn.n}, 18…23 тика — 100 %`);
  });
  for (const [frame, kind, x, y] of V1_POINTERS) {
    it(`${frame}: ${kind} в (${x}, ${y}) — 100 % непрозрачных пикселей`, async () => {
      const r = await pointerResidual('v1-new', frame, kind, x, y);
      console.log(`v1-new/${frame}: ${kind} ${r.n - r.bad}/${r.n}`);
      expect(r.n).toBeGreaterThan(50); // число: непрозрачных пикселей спрайта
      expect(r.bad).toBe(0);
    });
  }
});

// ---------------------------------------------------------------- вход набора v1-hp (правка кодом порта) и точки щелчков
/** Люди набора v1-new (after.tsg; консоль даёт свободные номера — найдены по касте, отряду и сфере, см. scenarios.md В1). */
export const V1_MEN = { priest: 311, driver: 320, lamas: [321, 322], lama: 323, comm: 275 } as const; // число: Man.index after.tsg
/** Груз лам (Man.cargo, 7 × u16: кукуруза, мясо, дерево, камень, золото, нефрит, …) — правка входа v1-hp. */
export const V1_CARGO: Readonly<Record<number, number[]>> = { 321: [5, 1, 0, 2, 0, 0, 0], 322: [0, 4, 0, 0, 9, 0, 0], 323: [3, 0, 12, 0, 0, 7, 0] }; // число: свои значения

/** v1-hp: after.tsg v1-new + жрец 311 — верховный (isHighPriest = 1, poisonImmune = 1 — vslot34 «сделать верховным»), груз лам. */
export function v1HpState(): GameState {
  const st = v1After(), p = prov(st);
  const by = new Map([...p.men[0]!.groups.flatMap(g => [g.leader, ...g.members]), ...p.men[0]!.singles].map(m => [m.index, m]));
  const pr = by.get(V1_MEN.priest)!;
  pr.isHighPriest = 1; pr.poisonImmune = 1;
  st.save.game.tribes[0]!.hasHighPriest[pr.sphere] = 1;
  for (const [i, c] of Object.entries(V1_CARGO)) by.get(Number(i))!.cargo = [...c];
  return st;
}

describe.runIf(v1Has('v1-new'))('вход набора v1-hp и точки щелчков (THEO_WRITE_V1=1 — записать work/16-panels-rest/v1/in/)', () => {
  it('сохранение v1-hp: правка не ломает кодек; точки щелчков людей — попадание порта ровно в них', async () => {
    const st = v1HpState();
    const bytes = saveGame(st);
    const back = loadGame(bytes, null);
    const bp = prov(back), all = [...bp.men[0]!.groups.flatMap(g => [g.leader, ...g.members]), ...bp.men[0]!.singles];
    expect(all.find(m => m.index === V1_MEN.priest)?.isHighPriest).toBe(1);
    for (const [i, c] of Object.entries(V1_CARGO)) expect(all.find(m => m.index === Number(i))?.cargo).toEqual(c);
    const { res } = await provRes();
    const sc = screenFromState(back, PROVINCE);
    await res.load(screenFiles(sc.province));
    const win = mapWindow(sc.panel);
    const men = peopleOnScreen(sc.province, sc.view, win);
    const pts: Record<string, { x: number; y: number; index: number }> = {};
    for (const [name, idx] of [['priest', V1_MEN.priest], ['driver', V1_MEN.driver], ['lama', V1_MEN.lama], ['comm', V1_MEN.comm]] as const) {
      const m = men.find(o => o.man.index === idx);
      expect(m, `${name} на экране`).toBeTruthy();
      let hit: { x: number; y: number } | null = null;
      for (let dy = -30; dy <= 10 && !hit; dy += 2) for (let dx = -8; dx <= 8 && !hit; dx += 2) { // число: поиск точки на теле
        const q = { x: m!.c.x + dx, y: m!.c.y + dy };
        if (manAt(q, sc.province, sc.view, win)?.index === idx) hit = q;
      }
      expect(hit, `${name}: точка щелчка`).not.toBeNull();
      pts[name] = { ...hit!, index: idx };
    }
    console.log('targets', JSON.stringify(pts), 'view', JSON.stringify(sc.view), sc.viewId, sc.panel);
    if (process.env.THEO_WRITE_V1) {
      mkdirSync(join(V1, 'in'), { recursive: true });
      writeFileSync(join(V1, 'in/v1-hp.tsg'), bytes);
      writeFileSync(join(V1, 'in/v1-hp-targets.json'), JSON.stringify(pts, null, 1) + '\n');
    }
  });
});

// ---------------------------------------------------------------- блок значков группы: «только каста», ползунок
describe.runIf(v1Has('v1-new'))('блок значков группы против кадров v1-new: «оставить только касту», ползунок (menSliderStep)', () => {
  const G1 = [275, 276, 280, 281, 284], DRV = [320, 321, 322]; // число: Man.index after.tsg — Comm1 + 2 лучника + 2 мечника; погонщик + 2 ламы
  it('сцена: консоли → пять каст → только лучник → группа Comm1 (ms-a) → одиночка → погонщик с ламами (ms-b): ползунка нет', async () => {
    const st = v1After();
    const c = await panelCtx(st);
    let p = panelsIdle(true);
    const step = (sel: number[], modal = false) => { p = menSliderStep(p, c, sel, modal); return !!panelUi(p, { selectedMen: sel, selectedBuilding: null }, null).menSliderGone; };
    for (let k = 0; k < 6; k++) step([], true); // шесть консолей (модальны) — помеченный при входе ползунок снят
    step([285, 286, 287, 275]); // пять каст (на кадре grp5 — больше трёх: ползунок подключён ✅)
    step([285]); // правый щелчок по портрету — один лучник
    const shots: [string, number[], boolean][] = [['only-caste', [285], step([285])], ['ms-a', G1, step(G1)]];
    step([275]); // GROUP → один ведущий (lead-sq, form-2)
    shots.push(['ms-b', DRV, step(DRV)]);
    expect(shots.map(s => s[2])).toEqual([false, true, true]); // после пяти каст подключён; группы после одиночки — снят
    for (const [frame, sel, gone] of shots) {
      const cc = await panelCtx(st, { selectedMen: sel, menSliderGone: gone });
      const f = await sideFrame(cc, { open: true, child: 'men' });
      dump(`v1-${frame}`, f);
      const d = diffArea(f, v1Frame('v1-new', frame), SIDE_AREA);
      console.log(`v1-new/${frame}: ${d.matched}/${d.total}, остаток ${d.residual} ${JSON.stringify(d.box)}`);
      expect(d.residual, frame).toBe(0);
      const other = await sideFrame(await panelCtx(st, { selectedMen: sel, menSliderGone: !gone }), { open: true, child: 'men' });
      if (sel.length > 1) expect(diffArea(other, v1Frame('v1-new', frame), SIDE_AREA).residual, `${frame}: с ползунком — не то`).toBeGreaterThan(500); // число: ползунок eps.raw
    }
  });
});

// ---------------------------------------------------------------- v1-hp: верховный жрец, груз лам, строй ≠ 0
describe.runIf(v1Has('v1-hp'))('панели одного против кадров v1-hp: верховный жрец (6 кнопок), погонщик и лама с грузом, строй 2', () => {
  const cases: [string, number, Partial<PanelUi>, string][] = [
    ['hp', V1_MEN.priest, {}, 'верховный жрец Луны: имя HTLE_GS_N_High…, портрет fopap, кнопки 0…5 (SpellPanel_Build: 4…5 — верховному)'],
    ['hp-spell5', V1_MEN.priest, {}, 'кнопка 5 при нехватке маны — выбор не меняется (нажата 0)'],
    ['drv-cargo', V1_MEN.driver, {}, 'погонщик: Σ груза двух лам отряда (FUN_080d4980)'],
    ['lama-cargo', V1_MEN.lama, {}, 'одна лама cVOLamaPanel2: свой груз (FUN_080d3e20)'],
    ['form-saved', V1_MEN.comm, {}, 'ведущий Comm1, строй Man+0x1bc = 2 (нажат 3gombb; FUN_080df830)'],
  ];
  for (const [frame, man, ui, why] of cases) {
    it(`${frame}: ${why}`, async () => {
      const st = v1HpState();
      const c = await panelCtx(st, { selectedMen: [man], ...ui });
      const f = await sideFrame(c, { open: true, child: 'men' });
      dump(`v1-${frame}`, f);
      const d = diffArea(f, v1Frame('v1-hp', frame), SIDE_AREA);
      console.log(`v1-hp/${frame}: ${d.matched}/${d.total}, остаток ${d.residual} ${JSON.stringify(d.box)}`);
      expect(d.residual, why).toBe(0);
    });
  }
});

describe.runIf(v1Has('v1-new'))('панели одного против кадров v1-new: строй 0 → 2 щелчком, погонщик без груза', () => {
  const cases: [string, number, number | null, string][] = [
    ['lead-sq', V1_MEN.comm, 0, 'после GROUP ведущий Comm1, строй 0 (сохранение — после щелчка: Man+0x1bc = 2, здесь — 0)'],
    ['form-2', V1_MEN.comm, null, 'щелчок по переключателю 3gombk (сообщение 0xb → труба 0x2f, строй 2): нажат 3gombb'],
    ['driver', V1_MEN.driver, null, 'погонщик после GROUP: Σ груза лам — 0'],
  ];
  for (const [frame, man, form, why] of cases) {
    it(`${frame}: ${why}`, async () => {
      const st = v1After();
      if (form !== null) for (const g of prov(st).men[0]!.groups) if (g.leader.index === man) g.leader.unk1bc = form;
      const c = await panelCtx(st, { selectedMen: [man] });
      const f = await sideFrame(c, { open: true, child: 'men' });
      const d = diffArea(f, v1Frame('v1-new', frame), SIDE_AREA);
      console.log(`v1-new/${frame}: ${d.matched}/${d.total}, остаток ${d.residual} ${JSON.stringify(d.box)}`);
      expect(d.residual, why).toBe(0);
    });
  }
});

/** spellcast.spn — cSprABitmapAdd, 17 кадров (вторая картинка spellcast_add.spn — тем же кадром, сложением); снимок
 *  v1-hp/cur-hp-spell2 (верховный жрец, кнопка 2 Moon3 — тип цели 4) — первый показ указателя, как cur-patrol. */
export const SPELL_RESIDUAL = 109; // число: кадр 0 (без анимации) — не совпало (из 240 пикс. вне второй картинки)
export const SPELL_NOMINAL_RESIDUAL = 241; // число: 24 тика → кадр 4 — не совпало (из 379)
describe.runIf(v1Has('v1-hp'))('указатель spellcast против кадра v1-hp (верховный жрец, Moon3 — над землёй)', () => {
  it(`cur-hp-spell2: вывод порта с анимацией таймера: 18…23 тика — 100 %; кадр 0 — остаток ${SPELL_RESIDUAL}, номинал — ${SPELL_NOMINAL_RESIDUAL}`, async () => {
    const r0 = await pointerResidual('v1-hp', 'cur-hp-spell2', 'spellcast', 250, 300); // число: точка сценария
    expect(r0.bad, 'кадр 0 (без анимации)').toBe(SPELL_RESIDUAL);
    const rn = await pointerResidual('v1-hp', 'cur-hp-spell2', 'spellcast', 250, 300, ticks('spellcast', NOMINAL_TICKS));
    expect(rn.bad, `номинал ${NOMINAL_TICKS} тика — кадр 4`).toBe(SPELL_NOMINAL_RESIDUAL);
    for (const t of SHOT_TICKS) {
      const a = ticks('spellcast', t);
      expect(pointerAnimFrame(a, 'spellcast', 17)).toBe(3); // число: кадров spellcast.spn
      const r = await pointerResidual('v1-hp', 'cur-hp-spell2', 'spellcast', 250, 300, a);
      expect(r.n).toBeGreaterThan(200); // число: непрозрачных пикселей кадра вне второй картинки
      expect(r.bad, `${t} тиков`).toBe(0);
    }
    console.log(`v1-hp/cur-hp-spell2: кадр 0 — ${r0.n - r0.bad}/${r0.n}, номинал — ${rn.n - rn.bad}/${rn.n}, 18…23 тика — 100 %`);
  });
});

describe.runIf(v1Has('v1-menu'))('окно выхода главного меню — второе состояние: курсор на Yes (фокус)', () => {
  it('menu-exit-yes: Exit → курсор на Yes — окно 100 % (Yes подсвечена: Add 8, 8, 8); menu-exit-2 — курсор ушёл', async () => {
    const app = await AppSession.open(diskFiles(), {}, {}, memoryStore());
    await app.res.load(exitFiles());
    const tap = (x: number, y: number) => { app.input({ kind: 'move', x, y }); app.tick(0); app.input({ kind: 'down', x, y, button: 0 }); app.tick(0); app.input({ kind: 'up', x, y, button: 0 }); app.tick(0); };
    tap(40, 560); // число: Exit (сценарий)
    const rect = windowStack(app.shell.windows).at(-1)!.rect;
    for (const [frame, x, y] of [['menu-exit-yes', 267 + 0x48 + 30, 242 + 0x4e + 10], ['menu-exit-2', 760, 560]] as const) { // число: точки сценария (v1_frames.py MENU_YES)
      app.input({ kind: 'move', x, y }); for (let i = 0; i < 12; i++) app.tick(0); // число: кадры — фокус и анимация курсора
      expect(app.shell.buttons.focus, frame).toBe(frame === 'menu-exit-yes' ? 'confirm-yes' : null);
      const f = app.render();
      const d = diffArea(f, v1Frame('v1-menu', frame), rect, [{ x: x - 2, y: y - 2, w: 40, h: 40 }]); // число: курсор (маска)
      console.log(`v1-menu/${frame}: ${d.matched}/${d.total}, остаток ${d.residual} ${JSON.stringify(d.box)}`);
      expect(d.residual, frame).toBe(0);
    }
  });
});

// ---------------------------------------------------------------- знак верховного жреца на карте (view/province/people.ts)
/** Кадр v1-hp/hp (жрец 311 — верховный) против v1-new/priest (тот же вид и камера, жрец обычный): разница — знак glmoon.sp1
 *  (Add). Знак своей палитрой .sp1 в (323, 462) объясняет 870 из 1209 его пикселей; остальные 339 — под телом жреца и
 *  соседями (люди рисуются после знака, их кадры анимации на двух снимках разные — Д-39). Палитрой экрана — 3. */
export const GLYPH_AT = { x: 323, y: 462 }; // число: найдено перебором (центр клетки жреца − (0, 20))
export const GLYPH_OK = 870; // число: совпавших пикселей знака (из 1209)
describe.runIf(v1Has('v1-hp') && v1Has('v1-new'))('знак верховного жреца data/8/gl<сфера>.sp1 — своя палитра (кадр v1-hp/hp)', () => {
  it(`своей палитрой — ${GLYPH_OK} пикселей знака, палитрой экрана — почти ни одного`, async () => {
    const { res } = await provRes();
    await res.load(['data/8/glmoon.sp1', 'data/8/pointer.raw']);
    const g = res.sprite('data/8/glmoon.sp1'), fr = g.sprite.frames[0]!;
    const hp = v1Frame('v1-hp', 'hp'), base = v1Frame('v1-new', 'priest');
    const px = (r: Uint8Array, j: number) => rgb565(r[j]!, r[j + 1]!, r[j + 2]!);
    const score = (pal: Uint16Array) => { let ok = 0;
      for (let yy = 0; yy < fr.height; yy++) for (let xx = 0; xx < fr.width; xx++) { const ix = fr.pixels[yy * fr.width + xx]!; if (!ix) continue;
        const j = ((GLYPH_AT.y + fr.y + yy) * 800 + GLYPH_AT.x + fr.x + xx) * 4; if (blendAdd(px(base.rgba, j), pal[ix]!) === px(hp.rgba, j)) ok++; } // число: экран 800, RGBA
      return ok; };
    expect(score(g.pal[0]!)).toBe(GLYPH_OK);
    expect(score(res.image('data/8/pointer.raw').pal)).toBeLessThan(10); // число: палитрой экрана — шум
  });
});
