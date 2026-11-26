// Состояния каталога этапа 31, кусок А — подсказки кнопок заклинаний жреца (SpellPanel_Build 0x80d14c0, «%s - %d mana - %s»)
// и кнопок предметов (cVOMagicItemPanel::vslot2 0x80d2a20, MI_*) в полосе сообщений провинции. Смотреть: вид msgbar с men=<индекс>
// и at=x,y (курсор на кнопке); цена заклинания — модуль магии: modules=magic=original. Правил игры здесь нет — правки полей людей
// провинции 25 стартового состояния, как консоль эталона (`man moonpriest 0 1`) в наборе a5-new этапа 14.
import { menOf, type GameState, type Man, type Province } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';

const PROV_25 = 0x19; // число: провинция 25 (Halls of Freedom)
const SLAVE = 25; // число: каста раба
/** Первый раб провинции 25 init.dat — №794 (становится жрецом). */
export const HELP_PRIEST = 794; // число: индекс человека init.dat
/** Герой init.dat с двумя предметами (Spearman_Hero №768: Immortal Shield — тип 9, Grappling Spears — тип 32; второй заменяется). */
export const HELP_HERO = 768; // число: индекс человека init.dat
const p25 = (s: GameState): Province => s.save.game.realm.provinces.items[PROV_25]!;

/** Раб №794 — жрец сферы `sphere` касты `caste` (добавка подкласса в потоке сохранения — по касте: у жреца isHighPriest). */
function priest(s: GameState, caste: number, sphere: number, high: boolean): GameState {
  const m = menOf(p25(s).men[0]!).find((x: Man) => x.index === HELP_PRIEST && x.caste === SLAVE);
  if (!m) throw new Error(`нет раба №${HELP_PRIEST} в провинции 25`);
  delete m.workBuilding;
  m.caste = caste; m.casteField = caste; m.sphere = sphere; m.isHighPriest = high ? 1 : 0;
  return s;
}

const SUN_PRIEST = 0, MOON_PRIEST = 21, NATURE_PRIEST = 23; // число: касты жрецов сфер 0, 1, 3 (как panels-man-priests этапа 14)
const SUN = 0, MOON = 1, NATURE = 3; // число: сферы (SPHERE)
const AXE_OF_FLAME = 14; // число: тип предмета (heroes-items.md §2, MI_AF)

export const HELP_SPELL_STATES: readonly BuiltState[] = [
  {
    id: 'help-spell-moon',
    title: 'Подсказка кнопки заклинания: жрец Луны (4 кнопки)',
    description: `Раб №${HELP_PRIEST} провинции 25 — жрец Луны (каста 21, сфера 1), не верховный: панель заклинаний, 4 кнопки. ` +
      'Курсор на кнопке 2 (0x3b, 10) — «White Wind - 300 mana - Attack spell - Select a region to cast this spell» (moon3, Moon3_MannaCost, ' +
      'moon3_desc). ✅ память эталона (help-panels, a5-new-priest: все 4 кнопки). ' +
      `Адрес: view=msgbar&state=built/help-spell-moon&men=${HELP_PRIEST}&at=709,447&modules=magic=original.`,
    build: s => priest(s, MOON_PRIEST, MOON, false),
  },
  {
    id: 'help-spell-sun-high',
    title: 'Подсказка кнопки заклинания: верховный жрец Солнца (6 кнопок)',
    description: `Раб №${HELP_PRIEST} — верховный жрец Солнца (каста 0, сфера 0, isHighPriest): 6 кнопок. Курсор на кнопке 5 (0x6a, 0x34) — ` +
      '«Ring of Flame - 500 mana - Attack spell - Select a region to cast this spell» (sun6, Sun6_MannaCost). 📖 (кнопки 4–5 у эталона не сняты). ' +
      `Адрес: view=msgbar&state=built/help-spell-sun-high&men=${HELP_PRIEST}&at=756,489&modules=magic=original.`,
    build: s => priest(s, SUN_PRIEST, SUN, true),
  },
  {
    id: 'help-spell-nature-high',
    title: 'Подсказка кнопки заклинания: верховный жрец Природы — кнопки 3 и 4 переставлены',
    description: `Раб №${HELP_PRIEST} — верховный жрец Природы (каста 23, сфера 3). Курсор на кнопке 3 (0x3b, 0x34) — «Help from Nature - 400 mana - ` +
      'Defence spell…»: в таблицах SpellPanel_Build на месте кнопки 3 — natural5 и Nature5_MannaCost (а кнопка 4 — natural4, Nature4). ' +
      `📖 (кадра эталона нет). Адрес: view=msgbar&state=built/help-spell-nature-high&men=${HELP_PRIEST}&at=709,489&modules=magic=original.`,
    build: s => priest(s, NATURE_PRIEST, NATURE, true),
  },
  {
    id: 'help-item-hero',
    title: 'Подсказка кнопки предмета: герой с двумя предметами',
    description: `init.dat: герой №${HELP_HERO} (Spearman_Hero) несёт Immortal Shield (тип 9), второй предмет (Grappling Spears) заменён на Axe of ` +
      'Flame (тип 14). Курсор на кнопке первого предмета — «Immortal Shield» (MI_SI: cVOMagicItemPanel::vslot2 0x80d2a20 — +0x50 кнопки = текст ' +
      'записи item+0xc), второго — «Axe of Flame» (MI_AF, ✅ память и кадр эталона a5-new-items). ' +
      `Адрес: view=msgbar&state=built/help-item-hero&men=${HELP_HERO}&at=680,390 (второй — at=750,390).`,
    build: s => { const h = menOf(p25(s).men[0]!).find((x: Man) => x.index === HELP_HERO)!; h.items[1] = { ...h.items[1]!, type: AXE_OF_FLAME }; return s; },
  },
];
