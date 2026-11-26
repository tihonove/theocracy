// Состояния каталога этапа 24, кусок В — подсказка под курсором в полосе сообщений провинции (вид лаборатории msgbar с at=x,y:
// src/app/msgbar-lab.ts, что под курсором — src/app/hover-help.ts). Подсказка — состояние вида; состояние задаёт, что окажется
// под курсором (камера, пирамида с людьми, драгоценности). Пирамиды — состояния этапа 16 (states/built/special.ts).
import type { GameState, Province } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';
import { SPECIAL_STATES } from './special.ts';

const PROV_25 = 0x19; // число: провинция 25 (Halls of Freedom)
const p25 = (s: GameState): Province => s.save.game.realm.provinces.items[PROV_25]!;
const special = (id: string) => SPECIAL_STATES.find(x => x.id === id)!;
/** Circle of Birth провинции 25 — клетка (37, 70) с тайлом 0x2aa; центр в мире ближнего вида (37·0x60 + 0x30, 70·0x3c/2). */
const BIRTH_WORLD = { x: 37 * 0x60 + 0x30, y: 70 * 0x3c / 2 }; // число: клетка (37, 70), CELL_W 0x60, CELL_H 0x3c
const PARK = { x: 320, y: 300 }; // число: точка экрана, куда встаёт Circle of Birth (окно карты (0, 0x1e))
const POOR = 100; // число: драгоценностей меньше цены церемонии EGY_DB_FOPAP_ARA (200)
const MOON = 1, MOON_PRIEST = 21; // число: сфера Луны (SPHERE.moon; High Moon Pyramid — Pyramd2), каста жреца Луны
/** Жрецу Луны внутри — сфера Луны (+0x1b8): у состояний этапа 16 раб, ставший жрецом, остаётся со сферой 5 («нет») — тогда
 *  Pyramid_FindHighPriestCandidate 0x81ba150 его не берёт при любом опыте (во «Входящие» этапа 16). */
function moonSphere(s: GameState): GameState {
  for (const m of p25(s).men.flatMap(l => l.singles)) if (m.caste === MOON_PRIEST && m.building !== undefined) m.sphere = MOON;
  return s;
}

export const HELP_STATES: readonly BuiltState[] = [
  {
    id: 'help-birth',
    title: 'Подсказка карты: Circle of Birth под курсором (320, 300)',
    description: 'init.dat, камера провинции 25 (viewX/viewY) так, что клетка (37, 70) с тайлом 0x2aa — в точке экрана (320, 300): ' +
      'cVOProvinceMap::GetHelpText 0x80bf450 — HTLE_BirthPoint (длинная строка — «маятник» после 0x14 кадров). ✅ кадры birth-* ' +
      'help_frames.py (там камера init.dat, точка (51, 152)). Адрес: view=msgbar&state=built/help-birth&at=320,300&ticks=60.',
    build: s => { const p = p25(s); p.viewX = BIRTH_WORLD.x - PARK.x; p.viewY = BIRTH_WORLD.y - (PARK.y - 0x1e); return s; }, // число: окно карты y = 0x1e
  },
  {
    id: 'help-pyramid-nopriest',
    title: 'Подсказка Ceremony: «No appropriate priest in the building»',
    description: 'Как special-pyramid-slaves (High Moon Pyramid №481, 6 рабов, жреца нет): cVOBldPyramid::vslot6 0x80f0660 — ' +
      'HTLE_GT_Bld_CeremonyB_NoPriest. ✅ кадры этапа 16 pyr-empty-hint / pyr-in-hint (полоса 100 %, tests/help-frames.test.ts). ' +
      'Адрес: view=msgbar&state=built/help-pyramid-nopriest&bld=481&at=708,473&modules=magic=original.',
    build: (s, env) => special('special-pyramid-slaves').build(s, env),
  },
  {
    id: 'help-pyramid-noxp',
    title: 'Подсказка Ceremony: « Inadequate experience of your priest»',
    description: 'Как special-pyramid-priest (жрец Луны без опыта, сфера Луны, и 3 раба внутри): HTLE_GT_Bld_CeremonyB_NoXP (Pyramid_FindHighPriestCandidate ' +
      '0x81ba150 — опыт < HIGHPRIEST_MINXP). Текст ✅ глазами (живой сеанс этапа 16 s16a-explore1 p6); панель и полоса ✅ кадры этапа 31 noxp (tests/ceremony-help-frames.test.ts). ' +
      'Адрес: view=msgbar&state=built/help-pyramid-noxp&bld=481&at=708,473&modules=magic=original.',
    build: (s, env) => moonSphere(special('special-pyramid-priest').build(s, env)),
  },
  {
    id: 'help-pyramid-nojewel',
    title: 'Подсказка Ceremony: «You need 200 jewels for the ceremony»',
    description: 'Как special-pyramid-ceremony (жрец Луны с опытом HIGHPRIEST_MINXP, сфера Луны), драгоценностей у племени 100 < EGY_DB_FOPAP_ARA: ' +
      'cPyramidBuilding::JewelsMissing 0x81ba2c0 ≠ 0 — HTLE_GT_Bld_CeremonyB_NoJewel («%d» — цена). ✅ кадры этапа 31 nojewel (selap HIGHPRIEST_MINXP=0, EGY_DB_FOPAP_ARA=1000; tests/ceremony-help-frames.test.ts). ' +
      'Адрес: view=msgbar&state=built/help-pyramid-nojewel&bld=481&at=708,473&modules=magic=original.',
    build: (s, env) => { moonSphere(special('special-pyramid-ceremony').build(s, env)); s.save.game.tribes[p25(s).owner]!.jewel = POOR; return s; },
  },
];
