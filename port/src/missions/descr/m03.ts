// М3 Hands of the Snake — cMission_Scroll, провинция 28 📖 formulas.md §2.3; ✅ С2 m3-scroll (39 человек Teotitlan в день
// брифинга, автовход, провал выходом → М4 +10 лет), С15 m3-win (герой 0x22 в (154,239) с 21 и 11, +SUV_SCROLL_JEWEL,
// владелец прежний, Dragon0 = день брифинга + 10 лет).
import { M, RESULT, COMPLETE, TRIBES } from '../handler.ts';
import { alive } from '../people.ts';
import { CASTE, ITEM, addJewels, bodyOf, createMan, killMan, manByIndex, menIn, placeHero, placeManCfg } from '../body.ts';
import { BASE, activate, failOnLeave, forceEnter, noPlayerMen, outcomeText, player, province, showInfo, textKey, type MCtx, type MissionDescr } from './base.ts';
import { FOG_BUILDING_VISION, FOG_ON, SIGHT_NONE, fogNow, manSight, maskFromFlags, type Man } from '../../core/index.ts';

const TEOTITLAN = 5; // число: племя вора (Start 0x8219240: vslot +0xe4(…, 0x1f, 5))
const NOT_COUNTED = 9; // число: племя 9 не трогается (Finish 0x82195c0)
const NEAR2 = 25; // число: dx² + dy² < 25 — точка достигнута (усечённый sqrt < 5, Check 0x8219320)
const HERO = { x: 154, y: 239, id: 3 }; // число: герой каста 0x22 в (154,239), имя 3 (Finish 0x82195c0) ✅ С15

/** Путь вора — 34 точки (таблица 0x86620a0, статический инициализатор 0x822469d) 📖. */
export const THIEF_PATH: readonly (readonly [number, number])[] = [ // число: таблица 0x86620a0
  [158, 248], [157, 253], [155, 256], [151, 253], [147, 271], [139, 282], [139, 293], [147, 309], [151, 312], [155, 319], // число: точки пути
  [157, 318], [161, 327], [163, 337], [164, 346], [167, 350], [168, 362], [180, 387], [194, 389], [201, 376], [204, 374], // число: точки пути
  [213, 374], [221, 373], [225, 377], [231, 387], [231, 394], [239, 410], [240, 418], [244, 427], [245, 437], [246, 447], // число: точки пути
  [244, 457], [237, 472], [237, 489], [243, 501], // число: точки пути
];
const LAST = THIEF_PATH.length - 1;

const thief = (c: MCtx): Man | null => {
  const i = c.live.sub.thief;
  return typeof i === 'number' && i ? manByIndex(province(c), i) : null;
};

/** Не видит ли игрок человека — Man_IsVisibleToPlayer 0x8099a30 == 2 (Finish 0x82195c0). Источник — тот же, что у вида и прочих
 *  читателей: живой туман провинции (этап 51, кусок Т — счётчики ведут события шага; сверен после кадра, до миссий — core/step.ts),
 *  core/fog.ts fogNow (этап 51, кусок Я; до него — счёт с нуля countFog: у чужих построек вплотную расходится по кольцам
 *  засветки). Живого тумана нет (провинция не открыта, лаборатория) — счёт с нуля: постройки (маска — шов экономики, нет — по
 *  флагам карты), свои на карте с радиусом +0xb0 (модуль боя: body.vision), круги Nature1; засада — hideTime/revealTime модуля
 *  боя. Нет модуля боя или карты — видимых нет. ✅ сцена g-m3 эталона (tests/verify-41g-m3.test.ts). */
export function m3Unseen(c: MCtx): (m: Man) => boolean {
  const body = bodyOf(c, c.prov), t = c.ctx.terrain?.(c.prov) ?? null;
  if (!body || !t) return () => true;
  const p = province(c), g = c.s.save.game, grid = { w: t.w, h: t.h }, sc = c.s.screen;
  const frame = sc.kind === 'province' && sc.province === c.prov ? sc.frames : Number.NaN;
  const vis = fogNow(p.fogLive, { province: p, grid, tribes: g.tribes, playerTribe: player(c), mask: c.ctx.buildingMask ?? (b => maskFromFlags(t.flags, grid, b)),
    buildingVision: FOG_BUILDING_VISION, radius: m => body.vision(m), eyes: p.magic?.fog }, frame);
  return m => manSight(m, body.hide?.(m) ?? { hideTime: 0, revealTime: 0 }, vis, g.tribes, player(c), FOG_ON) === SIGHT_NONE;
}

export const m03: MissionDescr = {
  ...BASE, no: M.scroll, province: 28, name: 'mission_name_03', // число: провинция миссии 3 (§1.1)
  initialize(c) { // 0x8219100 (в день срока, после ролика scroll.mpg): окно s0, misi003 (38 человек племени 5), автовход ✅ С2
    activate(c);
    showInfo(c.ctx, c.n, textKey(c.n, 'text_s', false));
    placeManCfg(c, c.prov);
    forceEnter(c, c.prov); // FUN_081fa470(realm, prov28, 0, 0, 1) — владельца 28 не проверяет
  },
  start(c) { // 0x8219240: вор — каста 0x1f (разведчик) племени 5 в путь[0] по сырым координатам; +0x44 = 1, +0x48 = 0
    const [x, y] = THIEF_PATH[0];
    const m = createMan(c, c.prov, CASTE.scout, TEOTITLAN, x, y, true);
    c.live.sub.thief = m ? m.index : 0;
    c.live.sub.thiefAlive = 1;
    c.live.sub.point = 0;
  },
  check(c) { // 0x8219320
    if (noPlayerMen(c)) return RESULT.fail;
    const t = thief(c);
    if (!t || !alive(t)) { c.live.sub.thief = 0; c.live.sub.thiefAlive = 0; return RESULT.success; } // мёртв / призрак / нет
    if (c.ctx.manOrdered?.(t)) return RESULT.none; // не стоит (mode +0x104 ≠ 6 или status +0x108 ≠ 0xd): идёт по приказу
    let k = typeof c.live.sub.point === 'number' ? c.live.sub.point : 0;
    if (k >= LAST) { killMan(c, c.prov, t, true); c.live.sub.thief = 0; return RESULT.fail; } // дошёл: вор исчезает со свитком
    const dx = t.x - THIEF_PATH[k][0], dy = t.y - THIEF_PATH[k][1];
    if (dx * dx + dy * dy < NEAR2) k++;
    c.live.sub.point = k;
    c.ctx.dispatch({ type: 'manMove', tribe: t.tribe, province: c.prov, men: [t.index], x: THIEF_PATH[k][0], y: THIEF_PATH[k][1] }); // FUN_080a85d0(вор, путь[k], 1, 0)
    return RESULT.none;
  },
  finish(c) { // 0x82195c0
    if (c.m.flags[COMPLETE] === RESULT.success) {
      // Man_Die + Man_Vaporize живых племён 0…10, кроме игрока и 9, которых игрок не видит («Scroll: N people are dead.»)
      const unseen = m3Unseen(c), p = province(c);
      for (let tr = 0; tr < Math.min(TRIBES, p.men.length); tr++) {
        if (tr === player(c) || tr === NOT_COUNTED) continue;
        for (const m of menIn(p.men[tr])) if (alive(m) && unseen(m)) killMan(c, c.prov, m, true);
      }
      outcomeText(c, false);
      placeHero(c, c.prov, CASTE.spearHero, HERO.x, HERO.y, HERO.id, [ITEM.Dragon_Ring, ITEM.Shield_of_Fire]);
      addJewels(c.s, c.prov, c.P.SUV_SCROLL_JEWEL); // Province_AddStock(prov, 6, SUV_SCROLL_JEWEL, 1) — казна ✅ С15 450 → 950
    } else outcomeText(c, false); // провал: вор и воины остаются
    c.live.sub.thief = 0;
  },
  onLeave: failOnLeave, // 0x82199c0
  reset: c => { c.live.sub = { thief: 0, thiefAlive: 1, point: 0 }; }, // 0x8219500
  autoBattle: () => false,
  surrender: () => false,
  keepsBattle: c => c.m.flags[COMPLETE] === RESULT.none,
  objective: (c, i) => i === 0 ? { text: 'mission03_obj_0', done: c.live.sub.thiefAlive === 0 } : null,
};
