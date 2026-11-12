// Случаи сверки экрана провинции с кадрами эталона (tests/province-view.test.ts) (кусок В этапа 6, критерий 9). Кадры — stages/6-shell/src/frames.py, наборы
// province-new (новая партия: Ok заставки → провинция 25) и province-<состояние> (сохранение каталога oracle/<состояние>@X:
// Load → Realm → правый клик по своей провинции). Нет кадра — тест падает с путём и командой пересоздания.
//
// Камера каждого кадра — по коду, не подбором: при входе — из сохранения («Coord1» журнала эталона ✅), смена вида —
// camera.ts (FUN_081d8c30 / FUN_081d8970 с точкой ZOOM, по которой кликает сценарий). Поза людей — подбором (Д-39);
// маски — tests/lib/province-frames.ts.
import { loadGame, type GameState } from '../../src/core/index.ts';
import { screenFromState, screenFiles, switchView, VIEW_FAR, VIEW_NEAR, type ProvinceScreen } from '../../src/view/province/index.ts';
import type { Resources } from '../../src/view/index.ts';
import { loadSave, provRes } from './province-frames.ts';
import { gameFile } from './data.ts';

const PROVINCE = 0x19; // число: провинция 25 — Ok заставки (cScenarioCampaign::vslot1) и Halls of Freedom сохранений
const ZOOM = { x: 320, y: 300 - 30 }; // число: frames.py ZOOM (320, 300) — в координатах окна карты (окно с y = 30)

/** Экран при входе (камера и вид — из сохранения); файлы провинции загружены (switchView нужна карта). */
async function enter(s: GameState): Promise<{ res: Resources; sc: ProvinceScreen }> {
  const { res } = await provRes();
  const sc = screenFromState(s, PROVINCE);
  await res.load(screenFiles(sc.province));
  return { res, sc };
}

/** Остаток вне масок, допустимый в кадре, и почему (по просмотру склеек «порт | эталон»). Туман войны порт считает
 *  (fog.ts), поэтому остаток — весь, вместе с «туманом» (пикселями, где эталон = картинка с тёмной палитрой). */
export interface Case { set: string; frame: string; screen: () => Promise<ProvinceScreen>; budget: number; why: string }
export const UFO = 400; // число: «НЛО» — ящерицы/змеи бродят по настоящему времени (FUN_081da310), одна-две по 60–200 пикс.
const NEWBORN = 260; // число: человек, появившийся при входе (спрайт раба с тенью ≈ 250 пикс.)
/** Дальний вид: идущие люди (Man.doing = 1) за 2–10 с между загрузкой и кадром сдвигаются — их точки (16 пикс. с
 *  кольцом) и их обзор (клетки тумана у края их круга); у s4/s6 — ещё люди без места, которых FUN_081ca040 ставит при
 *  входе (обзор и точки у площади и у моста). Остаток каждого кадра просмотрен по склейке (assumptions.md, «Кусок В2»). */
const FAR_WALK = 2000; // число: остаток дальнего вида s1–s3 и новой партии — 974…1846 пикс.
const FAR_VOID = 3500; // число: то же у s4-console (2120) и s6-year (3275: +7 рабов без места)

export const cases: Case[] = [];
{
  const s = () => loadGame(gameFile('data/campaign/init.dat'));
  const far = async () => { const { res, sc } = await enter(s()); return { res, sc: switchView(res, sc, VIEW_FAR) }; };
  cases.push(
    { set: 'province-new', frame: 'near-a', screen: async () => (await enter(s())).sc, budget: UFO, why: 'ящерицы/змеи (НЛО)' },
    { set: 'province-new', frame: 'near-b', screen: async () => (await enter(s())).sc, budget: UFO, why: 'ящерицы/змеи (НЛО)' },
    { set: 'province-new', frame: 'far', screen: async () => (await far()).sc, budget: FAR_WALK, why: 'идущие люди и их обзор' },
    { set: 'province-new', frame: 'near-c', screen: async () => { const { res, sc } = await far(); return switchView(res, sc, VIEW_NEAR, ZOOM); }, budget: UFO, why: 'НЛО' },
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
    { set: 'province-select', frame: 'near', screen: async () => (await enter(s())).sc, budget: UFO, why: 'НЛО' },
    { set: 'province-select', frame: 'select', screen: sel, budget: UFO, why: 'НЛО' },
    { set: 'province-select', frame: 'select-far', screen: async () => { const { res } = await provRes(); return switchView(res, await sel(), VIEW_FAR); }, budget: FAR_WALK, why: 'идущие люди и их обзор' },
  );
}
/** Люди без места (voidPosReason = 0 «родился», x = y = 0xffff): в сохранении есть, на карте их ставит при входе в
 *  провинцию FUN_081ca040 (из cProvince 0x81c81d0) — правило ядра, виду место взять неоткуда: s3-built — 2 (в кадре
 *  виден 1), s6-year — 7. */
const BORN: Record<string, number> = { 's3-built': 1, 's6-year': 7 }; // число: люди без места, видимые в кадре near-a
const VOID_FAR = new Set(['s4-console', 's6-year']);
for (const st of ['s1-orders', 's2-days', 's3-built', 's4-console', 's6-year']) {
  const s = () => loadSave(`5-core/saves/${st}/X.tsg`);
  const near = async () => { const { res, sc } = await enter(s()); return { res, sc: switchView(res, sc, VIEW_NEAR, ZOOM) }; };
  cases.push(
    { set: `province-${st}`, frame: 'enter', screen: async () => (await enter(s())).sc, budget: VOID_FAR.has(st) ? FAR_VOID : FAR_WALK, why: 'дальний вид (как открыл оригинал): идущие люди и их обзор' },
    { set: `province-${st}`, frame: 'near-a', screen: async () => (await near()).sc, budget: UFO + NEWBORN * (BORN[st] ?? 0), why: `НЛО; родились при входе: ${BORN[st] ?? 0}` },
    { set: `province-${st}`, frame: 'far', screen: async () => { const { res, sc } = await near(); return switchView(res, sc, VIEW_FAR); }, budget: VOID_FAR.has(st) ? FAR_VOID : FAR_WALK, why: 'идущие люди и их обзор' },
  );
}

