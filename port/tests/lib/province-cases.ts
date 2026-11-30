// Случаи сверки экрана провинции с кадрами эталона (tests/province-view.test.ts) (кусок В этапа 6, критерий 9). Кадры — stages/6-shell/src/frames.py, наборы
// province-new (новая партия: Ok заставки → провинция 25) и province-<состояние> (сохранение каталога oracle/<состояние>@X:
// Load → Realm → правый клик по своей провинции). Нет кадра — тест падает с путём и командой пересоздания.
//
// Камера каждого кадра — по коду, не подбором: при входе — из сохранения («Coord1» журнала эталона ✅), смена вида —
// camera.ts (FUN_081d8c30 / FUN_081d8970 с точкой ZOOM, по которой кликает сценарий). Поза людей — подбором (Д-39);
// маски — tests/lib/province-frames.ts.
import { loadGame, placeVoidMen, type GameState } from '../../src/core/index.ts';
import { provinceTerrain } from '../../src/app/terrain.ts';
import { screenFromState, screenFiles, switchView, VIEW_FAR, VIEW_NEAR, type ProvinceScreen } from '../../src/view/province/index.ts';
import type { Resources } from '../../src/view/index.ts';
import { loadSave, provRes } from './province-frames.ts';
import { gameFile } from './data.ts';

const PROVINCE = 0x19; // число: провинция 25 — Ok заставки (cScenarioCampaign::vslot1) и Halls of Freedom сохранений
const ZOOM = { x: 320, y: 300 - 30 }; // число: frames.py ZOOM (320, 300) — в координатах окна карты (окно с y = 30)

/** Экран при входе (камера и вид — из сохранения); файлы провинции загружены (switchView нужна карта). */
async function enter(s: GameState): Promise<{ res: Resources; sc: ProvinceScreen }> {
  const { res } = await provRes();
  await res.load(screenFiles(screenFromState(s, PROVINCE).province));
  // вход в провинцию расставляет людей без места (FUN_081ca040 — core/placemen.ts, этап 7; как enterProvince с картой)
  if (PLACE_VOID) placeVoidMen(s.save, PROVINCE, provinceTerrain(res, s.save.game.realm.provinces.items[PROVINCE]));
  return { res, sc: screenFromState(s, PROVINCE) };
}
/** Расставлять людей без места при входе (этап 7). false — как вид этапа 6 (для сравнения «до/после», tests/placemen.test.ts). */
export let PLACE_VOID = true;
export const setPlaceVoid = (v: boolean): void => { PLACE_VOID = v; };

/** Остаток вне масок — **точное** число пикселей, записанное по прогону и объяснённое по склейке «порт | эталон»
 *  (stages/6-shell/out/scenarios.md, «Провинция»): тест требует равенства, а не «не больше порога» — любое изменение вида
 *  или кадра эталона ловится и требует нового объяснения. Туман войны порт считает (fog.ts), поэтому остаток — весь,
 *  вместе с «туманом» (пикселями, где эталон = картинка с тёмной палитрой). Причины остатка (why):
 *   UFO     — «НЛО» ближнего вида: ящерицы/змеи бродят по настоящему времени (ufoList, FUN_081da310), в сохранении их нет;
 *             одна-две по 60–200 пикс. — остаток ближних кадров без других причин 62…364;
 *   BORN    — люди без места (voidPosReason 0, x = y = 0xffff): их ставит при входе FUN_081ca040 — с этапа 7 это делает
 *             ядро (core/placemen.ts), enter() ниже; остаток s3-built/s6-year near-a — уже только НЛО (62, 80);
 *   WALK    — дальний вид: идущие люди (Man.doing = 1) за 2–10 с между загрузкой и кадром сдвигаются — их точки (16 пикс.
 *             с кольцом) и их обзор (клетки тумана у края их круга); у s4/s6 — ещё обзор людей без места (BORN). */
export interface Case { set: string; frame: string; screen: () => Promise<ProvinceScreen>; residual: number; why: string }
/** Предел «тумана» в остатке ближних кадров: в них тумана нет (камера в обжитой части) — всё, что тёмное, — НЛО. */
export const UFO = 400; // число: «НЛО» — одна-две ящерицы/змеи по 60–200 пикс.
const UFO_WHY = 'НЛО: птицы cBird (+0x40da8; склейка их не рисует — этап 25)';
const WALK_WHY = 'идущие люди и их обзор (Man.doing = 1)';
/** Остаток каждого кадра (пикс.) — прогон 2026-11-12, кадры work/6-shell/frames (manifest-frames.sha256). s3-built и s6-year —
 *  после расстановки людей без места при входе (этап 7, core/placemen.ts): было 1846/487/1839 и 3275/1643/3275.
 *  Этап 25 (2026-11-26): маска анимаций построек (animRects) — по верным местам слоёв (таблица классов; у BUILDING_GFX.anims
 *  места были сдвинуты на поле) — province-new near-a/near-b и province-select/select: 200/236/236 → 155/156/156 (слои,
 *  что раньше были вне маски). «НЛО» ближних кадров — это птицы cBird (список +0x40da8, view/province/birds.ts): эта склейка
 *  их не рисует.
 *  Этап 36 (замечание 16): при входе люди с местом встают по очереди (FUN_081cd500 — занятая клетка или та, где встать нельзя,
 *  → ближайшая свободная): дальние кадры 974/1815/1807/1814/2120/2115/3181 → 0/290/282/289/61/56/32 — остаток «идущие люди»
 *  был в основном людьми, стоявшими у порта на барьерах и в общих клетках (55, 56, 762 новой партии и др.).
 *  Этап 37 (замечание 17): при входе выселяются из построек снятые с работы (FUN_081ca040) — 8 рабов 837–844, сидевших без
 *  работы в лесопилке 629 (s1-orders, s2-days, s3-built), нарисованы у неё, как у эталона: enter 290/290/289 → 176/176/175,
 *  far 282 → 172 — изменилось 114 пикс. (8 точек с кольцом), из них как у эталона 114 (enter) / 110 (far: 4 — перекрытие
 *  двух соседей, порядок рисования); прочие кадры не изменились. */
export const RESIDUAL: Readonly<Record<string, number>> = { // число: записанные остатки кадров (scenarios.md)
  'province-new/near-a': 155, 'province-new/near-b': 156, 'province-new/far': 0, 'province-new/near-c': 364,
  'province-s0-start/near-a': 200, 'province-s0-start/near-b': 236, 'province-s0-start/far': 0,
  'province-select/near': 236, 'province-select/select': 156, 'province-select/select-far': 0,
  'province-s1-orders/enter': 176, 'province-s1-orders/near-a': 64, 'province-s1-orders/far': 172,
  'province-s2-days/enter': 176, 'province-s2-days/near-a': 62, 'province-s2-days/far': 172,
  'province-s3-built/enter': 175, 'province-s3-built/near-a': 62, 'province-s3-built/far': 172,
  'province-s4-console/enter': 61, 'province-s4-console/near-a': 62, 'province-s4-console/far': 56,
  'province-s6-year/enter': 32, 'province-s6-year/near-a': 80, 'province-s6-year/far': 32,
};
const r = (set: string, frame: string): number => {
  const v = RESIDUAL[`${set}/${frame}`];
  if (v === undefined) throw new Error(`нет записанного остатка ${set}/${frame}`);
  return v;
};

export const cases: Case[] = [];
{
  const s = () => loadGame(gameFile('data/campaign/init.dat'));
  const far = async () => { const { res, sc } = await enter(s()); return { res, sc: switchView(res, sc, VIEW_FAR) }; };
  cases.push(
    { set: 'province-new', frame: 'near-a', screen: async () => (await enter(s())).sc, residual: r('province-new', 'near-a'), why: UFO_WHY },
    { set: 'province-new', frame: 'near-b', screen: async () => (await enter(s())).sc, residual: r('province-new', 'near-b'), why: UFO_WHY },
    { set: 'province-new', frame: 'far', screen: async () => (await far()).sc, residual: r('province-new', 'far'), why: WALK_WHY },
    { set: 'province-new', frame: 'near-c', screen: async () => { const { res, sc } = await far(); return switchView(res, sc, VIEW_NEAR, ZOOM); }, residual: r('province-new', 'near-c'), why: UFO_WHY },
  );
}
/** Выделение (кусок В2): набор province-select — новая партия, левый клик по разведчику (Man.index 1638, frames.py
 *  SELECT_MAN): в ближнем виде под ним select.raw (cMan::Paint 0x8099c00), в дальнем — точка цвета выделенного своего
 *  (0x85a1fc0, FUN_0809b6e0). */
export const SELECTED_MAN = 1638; // число: Man.index разведчика (frames.py SELECT_MAN)
{
  const s = () => loadGame(gameFile('data/campaign/init.dat'));
  const sel = async () => { const { sc } = await enter(s()); return { ...sc, people: { ...sc.people, selected: new Set([SELECTED_MAN]) } }; };
  cases.push(
    { set: 'province-select', frame: 'near', screen: async () => (await enter(s())).sc, residual: r('province-select', 'near'), why: UFO_WHY },
    { set: 'province-select', frame: 'select', screen: sel, residual: r('province-select', 'select'), why: UFO_WHY },
    { set: 'province-select', frame: 'select-far', screen: async () => { const { res } = await provRes(); return switchView(res, await sel(), VIEW_FAR); }, residual: r('province-select', 'select-far'), why: WALK_WHY },
  );
}
/** Люди без места (voidPosReason = 0 «родился», x = y = 0xffff): в сохранении есть, на карте их ставит при входе в
 *  провинцию FUN_081ca040 (из cProvince 0x81c81d0) — с этапа 7 ядро (placeVoidMen в enter()): s3-built — 2, s6-year — 7. */
const BORN: Record<string, number> = { 's3-built': 2, 's6-year': 7 }; // число: люди без места в сохранении X
const VOID_FAR = new Set(['s4-console', 's6-year']);
for (const st of ['s1-orders', 's2-days', 's3-built', 's4-console', 's6-year']) {
  const s = () => loadSave(`5-core/saves/${st}/X.tsg`);
  const near = async () => { const { res, sc } = await enter(s()); return { res, sc: switchView(res, sc, VIEW_NEAR, ZOOM) }; };
  cases.push(
    { set: `province-${st}`, frame: 'enter', screen: async () => (await enter(s())).sc, residual: r(`province-${st}`, 'enter'), why: `дальний вид (как открыл оригинал): ${WALK_WHY}${VOID_FAR.has(st) ? '; обзор людей без места' : ''}` },
    { set: `province-${st}`, frame: 'near-a', screen: async () => (await near()).sc, residual: r(`province-${st}`, 'near-a'), why: `${UFO_WHY}${BORN[st] ? `; люди без места (${BORN[st]}) расставлены при входе — core/placemen.ts` : ''}` },
    { set: `province-${st}`, frame: 'far', screen: async () => { const { res, sc } = await near(); return switchView(res, sc, VIEW_FAR); }, residual: r(`province-${st}`, 'far'), why: `${WALK_WHY}${VOID_FAR.has(st) ? '; обзор людей без места' : ''}` },
  );
}

/** s0-start (начало Prophecy: провинция → Realm → сохранение, этап 5): оригинал открывает провинцию ближним видом (как
 *  новая партия), затем кнопка «дальний» — дальний кадр совпал целиком (все люди стоят). */
{
  const s = () => loadSave('5-core/saves/s0-start/X.tsg');
  const near = async () => (await enter(s())).sc;
  cases.push(
    { set: 'province-s0-start', frame: 'near-a', screen: near, residual: r('province-s0-start', 'near-a'), why: UFO_WHY },
    { set: 'province-s0-start', frame: 'near-b', screen: near, residual: r('province-s0-start', 'near-b'), why: UFO_WHY },
    { set: 'province-s0-start', frame: 'far', screen: async () => { const { res, sc } = await enter(s()); return switchView(res, sc, VIEW_FAR); }, residual: r('province-s0-start', 'far'), why: 'нет остатка' },
  );
}
