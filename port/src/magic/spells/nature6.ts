// Nature6 Yellow Death (cSpell_Nature6, №24) — mechanics.md §7.4 Nature6: 100 кадров «облака» (частицы — рисование, но тратят
// ГСЧ), на кадре 101 — Nature6_Beasts ягуаров (каста 2, племя жреца, ATT +Nature6_ModifyAttack, HP +Nature6_ModifyHP)
// по спирали Spell_FindFreeCell от клетки жреца в момент ПРИКАЗА (MOON6_SPIRAL_PARITY; непроходимая/занятая клетка — ягуара
// нет); живут до кадра Nature6_EndTime; деструктор убивает живых ягуаров (и при гибели жреца). Проверка frame == 150 мертва
// (NATURE6_DEAD_CHECK). ✅ e-nature6: 12 ягуаров HP 300, гибнут на кадре 720. 📖
// Хозяин ягуара (cMan_Jaguar +0x20c) := жрец (шов SpellBody.setMaster); FollowMaster — combat/jaguar.ts (этап 41).

import { rndScaled } from '../../core/index.ts';
import { PHASE, arr, casterOf, endConc, findFreeCell, num, setPhase, spiralStart, type SpellClass } from '../base.ts';
import { DOING_GHOST, alive } from '../men.ts';

const JAGUAR = 2; // число: каста cMan_Jaguar
const HP = 0, ATT = 2; // число: индексы HP, ATT в bonus (Man_AddBonusHP 0x8098dc0, Man_AddBonusATT 0x8098e40)
const CLOUD = 100; // число: фаза 2 до кадра 100 (vslot8 0x8271750)
const DEAD_CHECK = 150; // число: frame == 150 → фаза 3 (недостижимо — NATURE6_DEAD_CHECK)
const MAX_PARTICLES = 49, LAST_NEW = 99; // число: pCount ≤ 49 && frame ≤ 99
const JITTER_N = 11, JITTER_K = -5; // число: trunc(Rnd·11 − 5)
const NEW_N = 4; // число: trunc(4·Rnd) ≠ 0 — новая частица
const SPREAD_N = 61, SPREAD_K = -30; // число: trunc(Rnd·61 − 30)

export const Nature6: SpellClass = {
  sprite: 'nature6', aim: 'none',
  init(sp, w) {
    sp.data = { beast: [], age: [], count: 0, px: [], py: [] }; // px/py (+0x5a0 + 8i) — точки частиц, только вид (этап 71)
    const c = w.body.man(sp.caster);
    if (c) spiralStart(sp, c.x, c.y); // FUN_082711a0: клетка жреца в момент приказа
  },
  tick(sp, w) {
    switch (sp.phase) {
      case PHASE.finished: setPhase(sp, PHASE.act); endConc(sp, w); sp.frame = 0; break;
      case PHASE.act: {
        if (sp.frame === DEAD_CHECK) { setPhase(sp, PHASE.act2); sp.frame = 0; }
        const age = arr(sp, 'age'), px = (sp.data.px ??= []) as number[], py = (sp.data.py ??= []) as number[];
        for (let i = 0; i < num(sp, 'count'); i++) { // частицы: положение — рисование (этап 71: vslot9 0x8271250), ГСЧ — как в оригинале
          age[i]++;
          if (age[i] % sp.animFrames === 0) { const jx = rndScaled(w.rng, JITTER_N, JITTER_K), jy = rndScaled(w.rng, JITTER_N, JITTER_K); px[i] = (px[i] ?? 0) + jx; py[i] = (py[i] ?? 0) + jy; }
        }
        const n = num(sp, 'count');
        if (n <= MAX_PARTICLES && sp.frame <= LAST_NEW && rndScaled(w.rng, NEW_N) !== 0) {
          age[n] = 0;
          const ox = rndScaled(w.rng, SPREAD_N, SPREAD_K), oy = rndScaled(w.rng, SPREAD_N, SPREAD_K);
          px[n] = sp.posX + ox; py[n] = sp.posY + oy; // +0x5a0/+0x5a4 := pos + разброс (vslot8 0x8271750)
          sp.data.count = n + 1;
        }
        if (sp.frame === CLOUD) setPhase(sp, PHASE.act2);
        break;
      }
      case PHASE.act2: { // ровно один кадр (frame 101)
        const c = casterOf(sp, w), beast = arr(sp, 'beast');
        for (let k = 0; k < w.P.Nature6_Beasts; k++) {
          const cell = findFreeCell(sp, w);
          const j = c ? w.body.createMan(cell.x, cell.y, JAGUAR, c.tribe) : null; // CreateManAt: занята/непроходима — null
          beast[k] = j?.index ?? 0;
          if (j && j.doing !== DOING_GHOST) {
            w.body.setMaster?.(j, c && c.doing !== DOING_GHOST ? c : null); // +0x20c := жрец (FUN_08240000; призрак — 0) — этап 41
            w.body.addBonus(j, ATT, w.P.Nature6_ModifyAttack);
            w.body.addBonus(j, HP, w.P.Nature6_ModifyHP);
          }
        }
        setPhase(sp, PHASE.end);
        break;
      }
      case PHASE.end: if (sp.frame >= w.P.Nature6_EndTime) return true; break;
    }
    return false;
  },
  destroy(sp, w) { // 0x8271c80: живым ягуарам (не призрак, жив) — Man_Die
    for (const i of arr(sp, 'beast')) {
      const m = w.body.man(i);
      if (m && alive(m)) w.body.die(m);
    }
  },
};
