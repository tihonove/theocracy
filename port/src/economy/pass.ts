// Проход провинций после суток Realm — FUN_081faba0 (cApplication.c) 📖. Три цикла по коллекции провинций, каждый со
// своим курсором (realm +0x5c4 Emulate, +0x5c6 EatHealBirth, +0x5c5 наместник — в сохранении Realm.unk5c4[0..2]) и бюджетом
// 21 мс настенного времени (0x15): не уложился — продолжит со следующей провинции в следующий раз. Порт детерминирован и
// бюджета не имеет: каждый цикл проходит все провинции, курсор делает полный круг и остаётся на месте ❓ (assumptions.md).
//   1. cProvince::Emulate (vslot57 0x81db390): производство/стройка/обучение за (сутки − lastEmulateDay)·86400 с —
//      только у провинций игрока (owner == playerTribe), у остальных лишь сдвигается lastEmulateDay («заморожены», ai.md) 📖;
//   2. Province_EatHealBirth 0x81db7e0 (food.ts) — тоже только у провинций игрока 📖;
//   3. Governor_Run 0x80ba970 у провинций игрока с наместником (Province_HasGovernor) — governor.ts.

import { SECONDS_PER_DAY, type GameState, type Province, type SimContext } from '../core/index.ts';
import { capacityOf, specOf } from './buildings.ts';
import { emulateBuilding, type EmuCtx } from './emulate.ts';
import { eatHealBirth } from './food.ts';
import { applyCache, newCache, recount } from './stock.ts';
import { governorRun, hasGovernor } from './governor.ts';
import { playerOnly, quietFor, type EconomyRuns } from './runs.ts';
import { ARM, ARM_UNK18C } from './armoury.ts';

/** Курсоры циклов в Realm.unk5c4: [0] — Emulate (+0x5c4), [1] — наместник (+0x5c5), [2] — EatHealBirth (+0x5c6) 📖. */
const CUR_EMULATE = 0, CUR_GOVERNOR = 1, CUR_EAT = 2; // число: индексы байтов +0x5c4/+0x5c5/+0x5c6 в Realm.unk5c4

/** Порядок обхода с курсора (полный круг). */
function* fromCursor(n: number, cur: number): Generator<number> {
  for (let k = 0; k < n; k++) yield (cur + k) % n;
}

/** Вместимость зданий — из selap (конструктор-из-потока перезаписывает +0xae, Store1_InitCommon 0x82dc480) 📖 ✅ B2.
 *  Порт загружает сохранение без модуля параметров, поэтому экономика выравнивает поле перед расчётом. */
export function refreshCapacity(p: Province, s: SimContext['params']): void {
  for (const b of p.buildings) if (specOf(b.type).capacity) b.capacity = capacityOf(b.type, s);
}

/** cProvince::Emulate (vslot57 0x81db390) 📖. `runs` — чьи провинции ведёт экономика (runs.ts; умолчание — оригинал). */
export function emulateProvince(st: GameState, index: number, day: number, ctx: SimContext, runs: EconomyRuns = playerOnly): void {
  const p = st.save.game.realm.provinces.items[index];
  const last = p.lastEmulateDay;
  const sec = (day - last) * SECONDS_PER_DAY;
  p.lastEmulateDay = day;
  if (last === 0 || last === day || !runs(st, p)) return; // +0x400fa — 0 в Prophecy; оригинал: owner == playerTribe 📖
  ctx = quietFor(st, p, ctx);
  refreshCapacity(p, ctx.params);
  const L = recount(st.save.game, p, ctx.params);
  const e: EmuCtx = { st, p, index, L, c: newCache(L), params: ctx.params, ctx };
  for (const b of [...p.buildings]) emulateBuilding(e, b, sec);
  applyCache(st.save.game, p, L, e.c, ctx.params,
    r => ctx.emit({ type: 'warning', text: `cProvince::Emulate : Negative resource amount (${r})` }));
}

/** FUN_081faba0 — шов экономики ядра (EconomyModule.provincesPass), после суток Realm. */
export function provincesPass(st: GameState, ctx: SimContext, runs: EconomyRuns = playerOnly): void {
  const realm = st.save.game.realm;
  const n = realm.provinces.items.length;
  const day = realm.day;
  for (const i of fromCursor(n, realm.unk5c4[CUR_EMULATE])) emulateProvince(st, i, day, ctx, runs);
  for (const i of fromCursor(n, realm.unk5c4[CUR_EAT]))
    eatHealBirth({ st, p: realm.provinces.items[i], index: i, params: ctx.params, ctx, runs }, day);
  for (const i of fromCursor(n, realm.unk5c4[CUR_GOVERNOR])) {
    const p = realm.provinces.items[i];
    if (p.owner === st.save.game.playerTribe && hasGovernor(p)) governorRun(st, i, ctx);
  }
}

/** После загрузки (шов EconomyModule.loaded): вместимость зданий из selap, как конструктор-из-потока оригинала (✅ B2) —
 *  Province Info «Storage capacity» верна сразу, а не после первых суток. */
export function afterLoad(st: GameState, params: SimContext['params']): void {
  for (const p of st.save.game.realm.provinces.items) {
    refreshCapacity(p, params);
    // cBld_Armourer::ctorLoad 0x827e8c0: прочитав 4 поля, пишет +0x18c = 1 📖
    for (const b of p.buildings) if (b.armoury) b.armoury[ARM.unk18c] = ARM_UNK18C;
  }
}
