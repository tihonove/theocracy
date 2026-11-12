// Экран провинции против кадров эталона (кусок В этапа 6, критерий 9). Кадры — stages/6-shell/src/frames.py, наборы
// province-new (новая партия: Ok заставки → провинция 25) и province-<состояние> (сохранение каталога oracle/<состояние>@X:
// Load → Realm → правый клик по своей провинции). Нет кадра — тест падает с путём и командой пересоздания.
//
// Камера каждого кадра — по коду, не подбором: при входе — из сохранения («Coord1» журнала эталона ✅), смена вида —
// camera.ts (FUN_081d8c30 / FUN_081d8970 с точкой ZOOM, по которой кликает сценарий). Поза людей — подбором (Д-39);
// маски — tests/lib/province-frames.ts.
import { describe, expect, it } from 'vitest';
import { loadGame, type GameState } from '../src/core/index.ts';
import { screenFromState, screenFiles, switchView, VIEW_FAR, VIEW_NEAR, type ProvinceScreen } from '../src/view/province/index.ts';
import type { Resources } from '../src/view/index.ts';
import { loadSave, provRes, verdict } from './lib/province-frames.ts';
import { gameFile } from './lib/data.ts';

const PROVINCE = 0x19; // число: провинция 25 — Ok заставки (cScenarioCampaign::vslot1) и Halls of Freedom сохранений
const ZOOM = { x: 320, y: 300 - 30 }; // число: frames.py ZOOM (320, 300) — в координатах окна карты (окно с y = 30)

/** Экран при входе (камера и вид — из сохранения); файлы провинции загружены (switchView нужна карта). */
async function enter(s: GameState): Promise<{ res: Resources; sc: ProvinceScreen }> {
  const { res } = await provRes();
  const sc = screenFromState(s, PROVINCE);
  await res.load(screenFiles(sc.province));
  return { res, sc };
}

/** Остаток вне масок, допустимый в кадре, и почему (по просмотру склеек «порт | эталон»). В дальнем виде остаток
 *  считается без «тумана» — пикселей, где эталон = та же картинка с тёмной палитрой (клетки вне видимости; видимость
 *  в порте не считается, assumptions.md). */
export interface Case { set: string; frame: string; screen: () => Promise<ProvinceScreen>; budget: number; why: string }
const UFO = 400; // число: «НЛО» — ящерицы/змеи бродят по настоящему времени (FUN_081da310), одна-две по 60–200 пикс.
const NEWBORN = 260; // число: человек, появившийся при входе (спрайт раба с тенью ≈ 250 пикс.)
const FAR_EDGE = 15000; // число: мягкий край тумана (маски data/8/visible/svv*.raw) и сдвиг идущих точек дальнего вида

export const cases: Case[] = [];
{
  const s = () => loadGame(gameFile('data/campaign/init.dat'));
  const far = async () => { const { res, sc } = await enter(s()); return { res, sc: switchView(res, sc, VIEW_FAR) }; };
  cases.push(
    { set: 'province-new', frame: 'near-a', screen: async () => (await enter(s())).sc, budget: UFO, why: 'ящерицы/змеи (НЛО)' },
    { set: 'province-new', frame: 'near-b', screen: async () => (await enter(s())).sc, budget: UFO, why: 'ящерицы/змеи (НЛО)' },
    { set: 'province-new', frame: 'far', screen: async () => (await far()).sc, budget: FAR_EDGE, why: 'край тумана' },
    { set: 'province-new', frame: 'near-c', screen: async () => { const { res, sc } = await far(); return switchView(res, sc, VIEW_NEAR, ZOOM); }, budget: UFO, why: 'НЛО' },
  );
}
/** Люди, которых нет в сохранении, а в кадре эталона они есть у площади (при входе в провинцию игра дорождает людей —
 *  правило экономики, этап 7; виду их взять неоткуда): s3-built — 1, s6-year — 7 (просмотр склеек). */
const BORN: Record<string, number> = { 's3-built': 1, 's6-year': 7 }; // число: люди, появившиеся при входе (кадры эталона)
for (const st of ['s1-orders', 's2-days', 's3-built', 's4-console', 's6-year']) {
  const s = () => loadSave(`5-core/saves/${st}/X.tsg`);
  const near = async () => { const { res, sc } = await enter(s()); return { res, sc: switchView(res, sc, VIEW_NEAR, ZOOM) }; };
  cases.push(
    { set: `province-${st}`, frame: 'enter', screen: async () => (await enter(s())).sc, budget: FAR_EDGE, why: 'дальний вид (как открыл оригинал): край тумана' },
    { set: `province-${st}`, frame: 'near-a', screen: async () => (await near()).sc, budget: UFO + NEWBORN * (BORN[st] ?? 0), why: `НЛО; родились при входе: ${BORN[st] ?? 0}` },
    { set: `province-${st}`, frame: 'far', screen: async () => { const { res, sc } = await near(); return switchView(res, sc, VIEW_FAR); }, budget: FAR_EDGE, why: 'край тумана' },
  );
}

describe('экран провинции против кадров эталона', () => {
  for (const c of cases) {
    it(`${c.set}/${c.frame}`, async () => {
      const { v } = await verdict(await c.screen(), c.set, c.frame);
      console.log(`${c.set}/${c.frame}: совпало ${v.matched}/${v.total} (${(100 * v.matched / v.total).toFixed(3)}%), маски ${JSON.stringify(v.masked)}, остаток ${v.residual} (туман ${v.fog}) ${JSON.stringify(v.residualBox)}, людей ${v.men}`);
      expect(v.residual - v.fog).toBeLessThanOrEqual(c.budget);
      if (c.frame.startsWith('near')) expect(v.fog).toBeLessThanOrEqual(UFO);
    }, 120_000); // число: подбор поз людей — до минуты на кадр
  }
});
