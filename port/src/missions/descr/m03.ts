// М3 Hands of the Snake — cMission_Scroll, провинция 28 📖 formulas.md §2.3; ✅ С2 m3-scroll (39 человек Teotitlan в день
// брифинга, автовход, провал выходом → М4 +10 лет), С15 m3-win (герой 0x22 в (154,239) с 21 и 11, +SUV_SCROLL_JEWEL,
// владелец прежний, Dragon0 = день брифинга + 10 лет).
import { M, RESULT, COMPLETE, TRIBES } from '../handler.ts';
import { alive } from '../people.ts';
import { CASTE, ITEM, addJewels, bodyOf, createMan, killMan, manByIndex, menIn, placeHero, placeManCfg } from '../body.ts';
import { BASE, activate, failOnLeave, forceEnter, noPlayerMen, outcomeText, player, province, showInfo, textKey, type MCtx, type MissionDescr } from './base.ts';
import type { Man } from '../../core/index.ts';

const TEOTITLAN = 5; // число: племя вора (Start 0x8219240: vslot +0xe4(…, 0x1f, 5))
const NOT_COUNTED = 9; // число: племя 9 не трогается (Finish 0x82195c0)
const NEAR2 = 25; // число: dx² + dy² < 25 — точка достигнута (усечённый sqrt < 5, Check 0x8219320)
const HERO = { x: 154, y: 239, id: 3 }; // число: герой каста 0x22 в (154,239), имя 3 (Finish 0x82195c0) ✅ С15
const VISION_RANGE = 3; // число: дальность осмотра = 3·обзор (как cSpell::GetRange — база 3·обзор) ❓ замена тумана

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

/** Видит ли игрок человека (Man_IsVisibleToPlayer == 2 — не видит). Тумана войны в порте нет ❓: «видим» — в пределах
 *  3·обзор от живого человека игрока (осмотр модуля боя, lookAll); без модуля боя видимых нет. */
function visibleSet(c: MCtx): Set<number> {
  const out = new Set<number>();
  const body = bodyOf(c, c.prov);
  if (!body) return out;
  for (const pm of menIn(province(c).men[player(c)])) {
    if (!alive(pm)) continue;
    for (const e of body.lookAll(pm.x, pm.y, VISION_RANGE * body.vision(pm))) out.add(e.index);
  }
  return out;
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
      const seen = visibleSet(c), p = province(c);
      for (let tr = 0; tr < Math.min(TRIBES, p.men.length); tr++) {
        if (tr === player(c) || tr === NOT_COUNTED) continue;
        for (const m of menIn(p.men[tr])) if (alive(m) && !seen.has(m.index)) killMan(c, c.prov, m, true);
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
