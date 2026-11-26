// Состояния каталога этапа 32, кусок Б — окно построений TeamHandler (FUN_08180230). Правка полей людей провинции 25 из
// init.dat (отряд, сетки строя +0x1e8 / места +0x1be, активная сетка +0x1bc, HP, опыт, каста), как консоль эталона; правил
// игры здесь нет. Смотреть: view=teamhandler&state=built/<id>[&leader=№][&at=x,y] (src/app/teamhandler-lab.ts).
import { menOf, type GameState, type Man, type Province } from '../../src/core/index.ts';
import type { BuiltState } from './index.ts';

const PROV_25 = 0x19; // число: провинция 25 (Halls of Freedom)
export const TEAM_HERO = 768, TEAM_COMM = 1612, TEAM_MOJAGUAR = 838; // число: герой Spearman_Hero №768, Comm1 №1612, раб №838 (init.dat)
const SIZE = 11, MID = 5, GRIDS = 4; // число: сетка 11 × 11, центр (5, 5), 4 сетки
const NO_PLACE = 0xffffffff; // число: место (−1, −1) — u32
const SPEARMAN = 1, SWORDSMAN = 26, ARCHER = 6, SLAVE = 25, PRIEST2 = 21, MOJAGUAR = 29; // число: касты (CASTES)
const p25 = (s: GameState): Province => s.save.game.realm.provinces.items[PROV_25]!;
function man(s: GameState, index: number): Man {
  const m = menOf(p25(s).men[0]!).find(x => x.index === index);
  if (!m) throw new Error(`нет человека №${index} в провинции 25`);
  return m;
}
const singles = (s: GameState, caste: number): Man[] => p25(s).men[0]!.singles.filter(m => m.caste === caste);

/** Отряд командира: `ms` — из одиночек в подчинённые; сетки заново (командир в центре всех 4; подчинённые сетки 0…3 —
 *  ряды под командиром слева направо), шаблоны `tpl`, активная сетка `grid`. */
function squad(s: GameState, leaderIdx: number, ms: Man[], grid = 0, tpl: readonly number[] = [-1, 0, 1, 4]): Man { // число: шаблоны нового командира (cFormationLeader)
  const l = p25(s).men[0]!, L = man(s, leaderIdx), g = l.groups.find(x => x.leader === L);
  if (!g) throw new Error(`№${leaderIdx} — не командир`);
  l.singles = l.singles.filter(m => !ms.includes(m));
  g.members.push(...ms);
  const cells = Array.from({ length: GRIDS }, () => new Array<number>(SIZE * SIZE).fill(0));
  const place = (m: Man, k: number, x: number, y: number) => {
    while (m.unk1be.length < 2 * GRIDS) m.unk1be.push(0); // число: пара (x, y) на сетку
    if (y >= SIZE) { m.unk1be[2 * k] = NO_PLACE; m.unk1be[2 * k + 1] = NO_PLACE; return; } // число: пара (x, y); не влез — места нет (−1, −1)
    cells[k]![x + y * SIZE] = m.index;
    m.unk1be[2 * k] = x; m.unk1be[2 * k + 1] = y; // число: пара (x, y)
  };
  for (let k = 0; k < GRIDS; k++) {
    place(L, k, MID, MID);
    ms.forEach((m, i) => place(m, k, i % SIZE, MID + 1 + k + Math.trunc(i / SIZE) * (k + 1))); // число: ряды ниже командира, шаг ряда — номер сетки
  }
  L.grids = { w: SIZE, h: SIZE, cells, tail: tpl.map(t => t >>> 0) };
  L.unk1bc = grid; L.unk1bd = 0;
  return L;
}

export const TEAM_STATES: readonly BuiltState[] = [
  {
    id: 'team-mojaguar',
    title: 'Окно построений: лидер-командир, не ведущий строй (MoJaguar), — его подчинённые в окне «одиноких»',
    description: `Раб-одиночка №${TEAM_MOJAGUAR} — командир MoJaguar (каста 29, vtable+0x98 = 0: строй не ведёт) с 6 копейщиками. Окно с ` +
      `leader=${TEAM_MOJAGUAR}: сетки и радио нет (FUN_08180090), в окне cVOInfWindow — его подчинённые (cVOInfWndClient: лидер есть — ` +
      `его список), cVOLClub — lcsqrlk.raw. Без правки (state=init, без leader) кадр = кадру эталона none ✅ (tests/team-frames.test.ts). ` +
      `Адрес: view=teamhandler&state=built/team-mojaguar&leader=${TEAM_MOJAGUAR}.`,
    build: s => {
      const l = p25(s).men[0]!, m = man(s, TEAM_MOJAGUAR);
      if (m.caste !== SLAVE) throw new Error(`№${TEAM_MOJAGUAR} — не раб`);
      m.workBuilding = 0; m.caste = MOJAGUAR; m.casteField = MOJAGUAR; // MoJaguar — cWorker (+workBuilding в .tsg)
      l.singles = l.singles.filter(x => x !== m);
      const ms = singles(s, SPEARMAN).slice(0, 6); // число: 6 копейщиков
      l.singles = l.singles.filter(x => !ms.includes(x));
      l.groups.push({ leader: m, members: ms });
      return s;
    },
  },
  {
    id: 'team-hero-squad',
    title: 'Окно построений: герой №768 с отрядом из 12 копейщиков (сетка 1)',
    description: `Копейщики-одиночки провинции 25 — подчинённые героя №${TEAM_HERO}; в сетке 0 — ряды под героем. Окно с leader=${TEAM_HERO}: ` +
      'сетка строя с 13 значками, радио строев (нажата 1), шаблонов (ни одна: шаблон сетки −1). ' +
      `Адрес: view=teamhandler&state=built/team-hero-squad&leader=${TEAM_HERO}.`,
    build: s => { squad(s, TEAM_HERO, singles(s, SPEARMAN).slice(0, 12)); return s; }, // число: 12 копейщиков
  },
  {
    id: 'team-hero-grid3',
    title: 'Окно построений: отряд героя, активная сетка 3 (шаблон 1)',
    description: `Тот же отряд; +0x1bc = 2 (кнопка строя 3 нажата), шаблон сетки 3 — 1 (нажата вторая кнопка шаблонов). ` +
      `Адрес: view=teamhandler&state=built/team-hero-grid3&leader=${TEAM_HERO}.`,
    build: s => { squad(s, TEAM_HERO, singles(s, SPEARMAN).slice(0, 12), 2); return s; }, // число: 12 копейщиков, сетка 3 (индекс 2)
  },
  {
    id: 'team-hero-overfull',
    title: 'Окно построений: герою отдано больше людей, чем мест в части шаблонов — кресты iksz.raw',
    description: 'Все одиночки провинции 25 (и работники — правка полей, как консоль) — подчинённые героя. На кнопках шаблонов, где мест меньше подчинённых ' +
      `(FUN_081a6240), — крест data/8/iksz.raw (PutBitmapAlfa). Адрес: view=teamhandler&state=built/team-hero-overfull&leader=${TEAM_HERO}.`,
    build: s => { squad(s, TEAM_HERO, [...p25(s).men[0]!.singles]); return s; },
  },
  {
    id: 'team-comm-squad',
    title: 'Окно построений: командир Comm1 №1612 с 5 мечниками',
    description: `Мечники-одиночки — подчинённые Comm1 №${TEAM_COMM}. Окно с leader=${TEAM_COMM}: значок командира в списке — вид 1 ` +
      `(energy2, без имени), выделение мигает (blink=0|1). Адрес: view=teamhandler&state=built/team-comm-squad&leader=${TEAM_COMM}.`,
    build: s => { squad(s, TEAM_COMM, singles(s, SWORDSMAN).slice(0, 5)); return s; }, // число: 5 мечников
  },
  {
    id: 'team-wounded',
    title: 'Окно построений: «одинокие» с разными HP и опытом — длины полос',
    description: 'Первым 17 одиночкам-бойцам HP = 300·k/16 и опыт = 1000·k/16 (k = 0…16): полосы значков (ширина energy2 − 2)·HP / CAP_HP ' +
      'и (ширина − 2)·опыт / MAX_XP (FUN_08183000). Адрес: view=teamhandler&state=built/team-wounded.',
    build: s => {
      const ms = p25(s).men[0]!.singles.filter(m => [SPEARMAN, SWORDSMAN, ARCHER].includes(m.caste)).slice(0, 17); // число: один ряд (0x11)
      ms.forEach((m, k) => { m.cur[0] = Math.max(1, Math.trunc((300 * k) / 16)); m.xp = Math.trunc((1000 * k) / 16); }); // число: CAP_HP 300, MAX_XP 1000, 16 шагов
      return s;
    },
  },
  {
    id: 'team-highpriest',
    title: 'Окно построений: верховный жрец среди «одиноких» — highpriests.spn',
    description: 'Раб-одиночка — верховный жрец Sun (каста 21, isHighPriest): значок из data/teamh/highpriests.spn (кадр по касте +0xb3, ' +
      'vtable+0x8c), остальные — people.spn. Адрес: view=teamhandler&state=built/team-highpriest.',
    build: s => {
      const m = singles(s, SLAVE)[0];
      if (!m) throw new Error('нет раба-одиночки');
      delete m.workBuilding; m.caste = PRIEST2; m.casteField = PRIEST2; m.isHighPriest = 1; m.sphere = 1; // число: сфера Sun
      return s;
    },
  },
  {
    id: 'team-no-leaders',
    title: 'Окно построений: командиры погибли — список лидеров пуст',
    description: 'У всех командиров провинции 25 HP 0 (их подчинённые остаются в отрядах): список лидеров пуст, лидера окна нет ' +
      '(с leader=768 — тоже: мёртвый лидер окна снимается, FUN_08180090). Адрес: view=teamhandler&state=built/team-no-leaders&leader=768.',
    build: s => { for (const g of p25(s).men[0]!.groups) g.leader.cur[0] = 0; return s; },
  },
];
