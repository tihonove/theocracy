// Этап 93: старты записей эталона (oracle93.py). Подмостки: сохранения эталона и человека, провинция — с постройками всех
// 57 типов, каких хватает места (Scroll не ставится: его развалины роняют оригинал при рисовании — этап 92), в разных
// состояниях: готова с needLeft = цена; стройка с needLeft 90 % цены (выше 70 %) и 30 % (ниже) посреди единицы; готова с needLeft 0;
// одна — под снос. Пишет .tsg кодеком порта: его грузят и эталон, и порт (сверка).
//   cd stages/93-spain-ruins/src && node --no-deprecation --import ./register.mjs mk-start.ts <enter|enter-men|capture|capture-pop|dragon>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { BUILDING_TYPES, CASTES, loadGame, menOf, saveGame, stepInPlace, type Building, type GameState, type Province } from '../../../port/src/core/index.ts';
import { costOf, specOf } from '../../../port/src/economy/buildings.ts';
import { mapFlags, placeError } from '../../../port/src/economy/place.ts';
import { BUILDING_GFX } from '../../../port/src/view/province/tables.gen.ts';
import { playMods, playWorld } from '../../../port/tests/playthrough/lib/play.ts';
import { selap } from '../../../port/tests/lib/realm.ts';

const W = `${homedir()}/workspace/theocracy/work`, OUT = `${W}/93-spain-ruins`, P = selap();
const T = (n: string) => BUILDING_TYPES.indexOf(n);
const slave = CASTES.indexOf('Slave');
const read = (f: string): GameState => loadGame(new Uint8Array(readFileSync(`${W}/${f}`)));
/** Тип того же класса сохранения, если такой постройки в игре нет. */
const LIKE: Record<string, string> = { Barrackb1: 'Barrack1', Barrackb2: 'Barrack1', Barrackb3: 'Barrack1', Schoolb1: 'School1', Schoolb2: 'School1',
  Schoolb3: 'School1', Farm3: 'Farm1', Tent: 'Oracle', RoadStone_N: 'Oracle', RoadStone_S: 'Oracle', RoadStone_W: 'Oracle', RoadStone_E: 'Oracle' };

/** Поставить в провинцию постройки всех типов, каких в ней нет (кроме Scroll), и дать всем разные состояния. */
async function furnish(s: GameState, prov: number, tribe: number, closed = false): Promise<void> {
  const all = s.save.game.realm.provinces.items, p = all[prov];
  const t = (await playWorld(s, [prov])).terrain(prov, true)!;
  const used = new Set(all.flatMap(q => q.buildings.map(b => b.index)));
  let next = 1;
  const free = () => { while (used.has(next)) next++; used.add(next); return next; };
  const skipped: string[] = [];
  // большие — первыми, чтобы поместились
  const types = BUILDING_TYPES.map((n, i) => ({ n, i })).filter(x => x.n !== 'Scroll' && BUILDING_GFX[x.i] && !p.buildings.some(b => b.type === x.i))
    .sort((a, b) => BUILDING_GFX[b.i]!.w * BUILDING_GFX[b.i]!.h - BUILDING_GFX[a.i]!.w * BUILDING_GFX[a.i]!.h);
  for (const { n, i } of types) {
    const like = T(LIKE[n] ?? n), proto = all.flatMap(q => q.buildings).find(b => b.type === like);
    if (!proto) { skipped.push(`${n} (образца нет)`); continue; }
    const g = BUILDING_GFX[i]!, flags = mapFlags(t, p);
    let at: { x: number; y: number } | null = null;
    for (let y = 34; y < t.h - 40 && !at; y++) for (let x = 18; x < t.w - 20; x++) { // число: поля карты (построек ИИ)
      if (placeError(s, p, { type: i, x, y, tribe }, t, flags, P) === 0) { at = { x, y }; break; }
    }
    if (!at) { skipped.push(`${n} (нет места)`); continue; }
    const b: Building = { ...structuredClone(proto), type: i, index: free(), ...at, w: g.w, h: g.h, unkC: 0 };
    p.buildings.push(b);
  }
  vary(p, tribe, closed);
  console.log(`провинция ${prov}: построек ${p.buildings.length}; не поставлены: ${skipped.join(', ') || '—'}`);
}
function vary(p: Province, tribe: number, closed: boolean): void {
  p.buildings.forEach((b, k) => {
    const cost = costOf(b.type, P), name = BUILDING_TYPES[b.type], paid = cost.some(c => c > 0);
    Object.assign(b, { tribe: name === 'Tent' || name.startsWith('RoadStone') ? 10 : tribe, workers: [], menInside: 0, unkB9: 0, constructResource: 7, constructTicksLeft: 0, // число: племя 10, «нет ресурса»
      assignedMen: b.assignedMen.map(() => 0), stock: [3, 2, 7, 4, 1, 1, 2] }); // число: запас каждого ресурса (виден его сброс)
    if (!paid) { // шахты, хижины миссий, палатка… — готовая
      Object.assign(b, { stage: 0, underConstruction: 0, needLeft: cost.slice() });
      if (specOf(b.type).kind === 'mine') b.stock = [0, 0, 0, 0, 0, 0, 0].map((_, r) => (r === specOf(b.type).prod!.resource ? 9 : 0)); // число: запас шахты
      return;
    }
    const kind = k % 4; // число: 4 состояния по кругу
    if (kind === 0) Object.assign(b, { stage: 2, underConstruction: 0, needLeft: cost.map(c => c) });
    if (kind === 1) Object.assign(b, { stage: 0, underConstruction: 1, needLeft: cost.map(c => Math.trunc(c * 90 / 100)) }); // число: 90 % — выше 70 %
    if (kind === 2) Object.assign(b, { stage: 1, underConstruction: 1, needLeft: cost.map(c => Math.trunc(c * 30 / 100)), constructResource: 2, constructTicksLeft: 5 }); // число: 30 %, единица дерева в работе
    if (kind === 3) Object.assign(b, { stage: 2, underConstruction: 0, needLeft: cost.map(() => 0) });
  });
  // закрытая провинция игрока считает стройку сама: материал в стройке без работников — деление на 0 в FUN_081b65f0 (0x81b68bb,
  // SIGFPE ✅ первая попытка сцены dragon) — запас стройкам не кладём, единицу не начинаем
  if (closed) for (const b of p.buildings) if (b.underConstruction) Object.assign(b, { stock: b.stock.map(() => 0), constructResource: 7, constructTicksLeft: 0 }); // число: нет ресурса
  const d = p.buildings.find(b => BUILDING_TYPES[b.type] === 'Hut' && !b.underConstruction) ?? p.buildings.find(b => BUILDING_TYPES[b.type] === 'Farm2' && !b.underConstruction);
  if (d) d.unkB9 = 1; // под снос («Under Demolition»): vslot59 отменяет снос
}
/** Рабы племени: `n` — внутри построек и приписаны к ним (по одному на постройку), ещё `n` приписаны, но снаружи. */
function staff(s: GameState, p: Province, tribe: number, n: number): number[] {
  const all = s.save.game.realm.provinces.items, ids: number[] = [];
  const used = new Set(all.flatMap(q => [...q.men.flatMap(l => menOf(l)), ...q.enterPositions.flatMap(e => menOf(e.men))].map(m => m.index)));
  for (const u of s.save.game.realm.realmUnits.items as unknown as { men?: Province['men'][number] }[]) if (u.men) for (const m of menOf(u.men)) used.add(m.index);
  const proto = all.flatMap(q => q.men.flatMap(l => l.singles)).find(m => m.caste === slave && m.cur[0] > 0 && !m.items.length)!;
  const hosts = p.buildings.filter(b => b.tribe === tribe && b.unkB9 === 0 && ['Farm1', 'Hut', 'Goldsmith1', 'Mstore', 'Quarry', 'School1', 'Store1', 'Farm2'].includes(BUILDING_TYPES[b.type]));
  let next = 3000; // число: номера людей — выше занятых
  for (let k = 0; k < 2 * n; k++) { // число: внутри и снаружи
    while (used.has(next)) next++;
    used.add(next);
    const b = hosts[k % hosts.length], inside = k < n;
    p.men[tribe].singles.push({ ...structuredClone(proto), index: next, tribe, unk1a0: 1 << tribe, x: inside ? 0xffff : 0xffff, y: 0xffff, building: inside ? b.index : 0, workBuilding: b.index }); // число: «места нет» (вход расставит)
    b.assignedMen[slave]++;
    if (inside) { b.workers.push(next); b.menInside++; }
    ids.push(next);
  }
  return ids;
}
const save = (name: string, s: GameState) => { mkdirSync(`${OUT}/${name}`, { recursive: true }); writeFileSync(`${OUT}/${name}/start.tsg`, saveGame(s)); };

const which = process.argv[2];
if (which === 'enter' || which === 'enter-men') { // вход игрока (170 человек у точки входа 1, этап 88) в провинцию 41 — испанскую
  const s = read('88-enemy-tactics/oracle/p41/start.tsg'), p = s.save.game.realm.provinces.items[41];
  p.owner = 6; // число: испанцы
  await furnish(s, 41, 6);
  if (which === 'enter-men') console.log('рабы испанцев:', staff(s, p, 6, 6).join(' ')); // число: 6 внутри и 6 снаружи
  save(which, s);
} else if (which === 'capture' || which === 'capture-pop') { // высадка в 25 игрока (этап 28, lose-spain): следующие сутки — осада
  const s = read('28-verify-late/scenes/lose-spain/before.tsg'), p = s.save.game.realm.provinces.items[25];
  await furnish(s, 25, 0, true);
  // бойцов почти нет — испанцы победят; рабочие остаются (capture-pop — и внутри построек)
  const l = p.men[0], keepers = new Set(l.singles.filter(m => CASTES[m.caste] === 'Swordsman').slice(0, 2).map(m => m.index)); // число: 2 мечника
  l.groups = [];
  l.singles = l.singles.filter(m => m.caste === slave ? true : keepers.has(m.index)).filter((m, k) => m.caste !== slave || k % 4 === 0); // число: каждый четвёртый раб
  if (which === 'capture-pop') console.log('рабы игрока:', staff(s, p, 0, 6).join(' ')); // число: 6 и 6
  const world = await playWorld(s, [25]), mods = playMods(), day = s.save.game.realm.day;
  for (let k = 0; k < 40 && !p.underAttack; k++) { s.timer.locks = 0; stepInPlace(s, { dtUs: s.save.game.realm.msPerDay * 1000 }, mods, P, world); } // число: мс → мкс, предел суток
  console.log('осада', p.underAttack, 'сутки', day, '→', s.save.game.realm.day, 'у входов', p.enterPositions.map(e => menOf(e.men).length).join(' '), 'своих', menOf(p.men[0]).length);
  s.save.game.realm.provinces.items[5].owner = 0; // число: ещё одна провинция игрока — иначе после потери 25 GAME OVER (SPAIN) ✅ и сохранить нельзя
  save(which, s);
} else if (which === 'dragon') { // М6: таймер Dragon1 — на следующие сутки (этап 28, m6); 43 — у игрока
  const s = read('28-verify-late/scenes/m6/before.tsg'), p = s.save.game.realm.provinces.items[43];
  await furnish(s, 43, 0, true);
  console.log('рабы игрока:', staff(s, p, 0, 4).join(' ')); // число: 4 и 4
  save(which, s);
} else throw new Error(`нет сцены ${which}`);
