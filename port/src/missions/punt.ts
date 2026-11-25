// Лодка испанцев cPunt (этап 23, stages/23-mechanics/out/punt.md): картинка у берега провинции высадки.
//   FUN_081ed050(prov) 📖: если провинция в «настоящем» режиме (vslot54 0x81d03f0 → +0x400fb realMode: игрок внутри) и её
//     номер 15, 25 или 32 — new cPunt (0x817a340), FUN_0817a380(punt, DAT_0865a1e0 + 8·номер) — точка в пикселях карты,
//     prov.vslot37 0x81ee6b0 — в конец ufoList (+0x40b8c); в любом случае puntChecked (+0x40a51) := 1 (в .tsg ✅).
//   Кто зовёт: высадка испанцев (cMissionTimer_Spain0/1::Fire 0x82138d0 / 0x8213ad0) — по провинции высадки; вход в
//     провинцию (cProvince::vslot1 0x81c81d0, после MissionList_Start) — если puntChecked; консоль `punt` (cProvinceShell,
//     в порте нет). Сброс puntChecked — только конструктор новой провинции cProvince 0x81c7a00; читает/пишет его сохранение
//     (0x81ebaa0 / 0x81ec650) 📖: раз высадились — навсегда.
//   cPunt::vslot2 0x817aa40 (шаг ufoList в cProvince::Do 0x81da420): кадр +0xc := (кадр + 1) mod числа кадров
//     punt_anim.spn; «удалить» — только если +0x1c = 0, а его ставит в 0 лишь FUN_0817a480, которого никто не зовёт 📖 —
//     лодка живёт до выхода из провинции (cProvince::vslot2 0x81c9110 удаляет весь ufoList). ГСЧ не тратит 📖.
// Живое состояние (не в .tsg, как ufoList) — Province.punts; рисует вид (src/app/punt-view.ts).

import type { GameEvent, GameState, Province } from '../core/index.ts';

/** Провинции с лодкой: сравнения FUN_081ed050 (0xf, 0x19, 0x20) 📖. Провинция 5 из таблицы высадок — без лодки. */
export const PUNT_PROVINCES: readonly number[] = [15, 25, 32]; // число: 0xf, 0x19, 0x20 в FUN_081ed050 0x81ed050
/** Точки лодки DAT_0865a1e0 + 8·номер (статический инициализатор cProvince.c: пиксели карты провинции, левый верх) 📖. */
export const PUNT_POINTS: Readonly<Record<number, { x: number; y: number }>> = {
  15: { x: 0x1657, y: 0x5ce }, // число: DAT_0865a258/25c = (5719, 1486)
  25: { x: 0xde4, y: 0x2c8 },  // число: DAT_0865a2a8/2ac = (3556, 712)
  32: { x: 0x980, y: 0x391 },  // число: DAT_0865a2e0/2e4 = (2432, 913)
};
/** Число кадров data/8/punt/punt_anim.spn (cAnimBitmap +0x38, DAT_08645098) — файл игры ✅ (тест punt-*.test.ts читает файл). */
export const PUNT_FRAMES = 1; // число: кадров в punt_anim.spn (= punt_shadow.spn, иначе Fatal в FUN_0817a380)

/** Объект cPunt: +0x10/+0x14 точка, +0xc кадр (конструктор его не ставит ❓ — в порте 0). */
export interface Punt { x: number; y: number; frame: number }

declare module '../core/save/types.ts' {
  interface Province {
    /** Лодки cPunt в ufoList открытой провинции (этап 23) — живое состояние, в .tsg нет. */
    punts?: Punt[];
  }
}

declare module '../core/command.ts' {
  interface EventMap {
    /** FUN_0817a380: «Punt added to province pixel(%d,%d)» — лодка встала в ufoList открытой провинции. */
    puntAdded: { province: number; x: number; y: number };
  }
}

/** vslot54 0x81d03f0 (+0x400fb realMode): игрок внутри провинции — в порте экран провинции с этим номером. */
export const realMode = (s: GameState, prov: number): boolean => s.screen.kind === 'province' && s.screen.province === prov;

const provOf = (s: GameState, prov: number): Province | undefined => s.save.game.realm.provinces.items[prov];

/** FUN_081ed050 0x81ed050: лодка в открытой провинции 15/25/32; puntChecked := 1 всегда. */
export function puntCheck(s: GameState, prov: number, emit: (e: GameEvent) => void): void {
  const p = provOf(s, prov);
  if (!p) return;
  const at = PUNT_POINTS[prov];
  if (realMode(s, prov) && at && PUNT_PROVINCES.includes(prov)) {
    (p.punts ??= []).push({ x: at.x, y: at.y, frame: 0 });
    emit({ type: 'puntAdded', province: prov, x: at.x, y: at.y });
  }
  p.puntChecked = 1;
}

/** Вход (cProvince::vslot1 0x81c81d0, после MissionList_Start и вида при входе): `if (puntChecked) FUN_081ed050(this)`. */
export function puntEnter(s: GameState, prov: number, emit: (e: GameEvent) => void): void {
  if (provOf(s, prov)?.puntChecked) puntCheck(s, prov, emit);
}

/** Кадр провинции (cProvince::Do: vslot2 узлов ufoList): кадр лодки по кругу; удалений нет. */
export function puntFrame(s: GameState, prov: number): void {
  for (const u of provOf(s, prov)?.punts ?? []) u.frame = (u.frame + 1) % PUNT_FRAMES;
}

/** Выход (cProvince::vslot2 0x81c9110): ufoList удаляется целиком — лодки тоже. */
export function puntLeave(s: GameState, prov: number): void {
  const p = provOf(s, prov);
  if (p) delete p.punts;
}
