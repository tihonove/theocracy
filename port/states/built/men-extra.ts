// Состояния каталога этапа 14, кусок А5 (доп. панели одного человека и окно работ наместника): провинция 25 стартового
// состояния с правками полей людей — как консоль эталона (`man <каста> 0 1`, GROUP) ✅ кадры наборов a5-new / a5-s6-year.
// Смотреть: вид panel-man лаборатории с men=<индекс> (индексы — в описании), panel-info. Правил игры здесь нет.
import { menOf, type GameState, type Man, type Province } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';

const PROV_25 = 0x19; // число: провинция 25 (Halls of Freedom)
const HERO = 768; // число: Spearman_Hero init.dat (ведёт строй, два предмета)
const p25 = (s: GameState): Province => s.save.game.realm.provinces.items[PROV_25];
const slaves = (s: GameState) => menOf(p25(s).men[0]!).filter(m => m.caste === 25); // число: каста Slave
/** Сменить касту раба: добавка подкласса в потоке сохранения — по касте (core/save/codec.ts MAN_EXTRA): у раба cWorker
 *  (workBuilding), у жреца — isHighPriest, у погонщика (0x1e) — снова cWorker, у ламы и наместника — нет. */
function recaste(m: Man, caste: number, extra: Partial<Man> = {}): void {
  delete m.workBuilding;
  m.caste = caste; m.casteField = caste;
  Object.assign(m, extra);
}

export const MEN_EXTRA_STATES: readonly BuiltState[] = [
  {
    id: 'panels-man-priests',
    title: 'Жрецы пяти сфер (панель заклинаний)',
    description: 'Пять рабов провинции 25 стали жрецами (каста Moon/Star/Nature/Soul/Sun priest, сфера 0…4; первый — верховный): ' +
      'панель заклинаний cVOSpellPanel (vker.raw, 4 кнопки сферы, верховному 6). men=<индекс первого раба…>.',
    build: s => {
      const PRIEST = [0, 21, 22, 23, 24]; // число: касты жрецов по сфере 0…4 (CASTES)
      slaves(s).slice(0, PRIEST.length).forEach((m, i) => recaste(m, PRIEST[i]!, { sphere: i, isHighPriest: i === 0 ? 1 : 0 }));
      return s;
    },
  },
  {
    id: 'panels-man-squads',
    title: 'Отряды: герой с лучниками, погонщик с ламами',
    description: `Герой ${HERO} (Spearman_Hero, строй, два предмета) ведёт трёх лучников; раб стал погонщиком (0x1e) и ведёт двух лам ` +
      '(0x1c) с грузом 1…6: панели строя, UNGROUP, cVOLamaDriverPanel (Σ груза), cVOLamaPanel2.',
    build: s => {
      const p = p25(s), own = menOf(p.men[0]!);
      const g = p.men[0]!.groups.find(x => x.leader.index === HERO)!;
      const archers = own.filter(m => m.caste === 6).slice(0, 3); // число: три лучника
      p.men[0]!.singles = p.men[0]!.singles.filter(m => !archers.includes(m));
      g.members.push(...archers);
      const [d, a, b] = slaves(s);
      recaste(d!, 0x1e, { workBuilding: 0 }); recaste(a!, 0x1c); recaste(b!, 0x1c); // число: LamaDriver (cWorker), Lama
      a!.cargo = [1, 2, 3, 4, 5, 6, 0]; b!.cargo = [6, 5, 4, 3, 2, 1, 0]; // число: груз проб
      p.men[0]!.singles = p.men[0]!.singles.filter(m => m !== a && m !== b && m !== d);
      p.men[0]!.groups.push({ leader: d!, members: [a!, b!] });
      return s;
    },
  },
  {
    id: 'panels-info-governor',
    title: 'Наместник включён (окно работ)',
    description: 'Раб провинции 25 стал наместником (каста 7), governorOn = 1, работы 0…3 — keepSum 2000/4000/6000/8000: в Province ' +
      'Info нажата кнопка наместника и видно окно работ cVOJobWindow (ползунки включённых работ).',
    build: s => {
      const p = p25(s);
      recaste(slaves(s)[0]!, 7); // число: каста Governor
      p.governorOn = 1;
      p.jobs.filter(j => j.type < 4).forEach(j => { j.value = (j.type + 1) * 2000; }); // число: keepSum 20…80 %
      return s;
    },
  },
];
