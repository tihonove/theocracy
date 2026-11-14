// Вид лаборатории `realm-units` (этап 10): отряды Realm, дороги с отрядами, города со стоянками, отношения держав — таблицами
// по состоянию (поля сохранения, имена — src/realm/model.ts) и пути отрядов по маршруту (Realm_RouteDays). Карта с отрядами —
// вид `realm` (этап 6: точки отрядов +0x52/+0x56). Работает на любом наборе модулей (заглушки — отряды стоят).

import type { GameState } from '../core/index.ts';
import { CASTES } from '../core/index.ts';
import { F, rationCorn, rationMeat, routeDays, storeGet, T, unitCross, unitProvince } from '../realm/index.ts';
import type { Session } from '../lab/session.ts';

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const table = (id: string, head: string[], rows: (string | number)[][]) =>
  `<table id="${id}"><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${esc(String(c))}</td>`).join('')}</tr>`).join('')}</table>`;
const RES = 6; // число: ресурсов 0…5 в складе отряда

/** HTML таблиц Realm. */
export function realmTablesHtml(s: GameState): string {
  const g = s.save.game, r = g.realm;
  const units = table('realm-units', ['#', 'племя', 'город', 'провинция', 'точка', 'армия', 'люди', 'едоки к/м/о', 'вместимость', 'склад 0…5',
    'пайки к/м', 'команды (текущая *)', 'маршрут A→B', 'сутки до цели'],
  r.realmUnits.items.map((u, i) => {
    const men = [...u.men.groups.flatMap(x => [x.leader, ...x.members]), ...u.men.singles];
    const castes = [...new Set(men.map(m => m.casteField))].map(c => `${CASTES[c] ?? c}×${men.filter(m => m.casteField === c).length}`).join(' ');
    const cmd = u.cmds.items[u.currentCmd];
    const target = cmd ? cmd.unk10 - 1 : -1;
    const at = unitCross(u);
    const days = at >= 0 && target >= 0 ? routeDays(r, g.tribes, at, target, u.fields[F.tribe], cmd.unk4).days : '';
    return [i, u.fields[F.tribe], at, unitProvince(u), `${u.fields[F.x]},${u.fields[F.y]}`, u.fields[F.army], castes,
      `${u.fields[F.cornEaters]}/${u.fields[F.meatEaters]}/${u.fields[F.bothEaters]}`, u.fields[F.capacity],
      Array.from({ length: RES }, (_, k) => storeGet(u, k)).join('/'), `${rationCorn(u)}/${rationMeat(u)}`,
      u.cmds.items.map((c, k) => `${k === u.currentCmd ? '*' : ''}${c.cls.replace(/^c(UCMD|UnitCMD)/, '')}(${c.unk10 - 1})`).join(' '),
      u.tail[T.provA] ? `${u.tail[T.provA] - 1}→${u.tail[T.provB] - 1}` : '', days];
  }));
  const roads = table('realm-roads', ['дорога', 'A', 'B', 'точек', 'отряды (позиция, шаг)'],
    r.roads.items.map((x, i) => ({ x, i })).filter(({ x }) => x.units.items.length)
      .map(({ x, i }) => [i, x.fields[0], x.fields[2], x.points.values.length >> 1, x.units.items.map(it => `${it.unit}@${it.point[0]}${it.point[1] | 0 ? (it.point[1] | 0) > 0 ? '+' : '−' : ''}`).join(' ')]));
  const towns = table('realm-towns', ['город', 'провинция', 'владелец', 'отряды'],
    r.crosses.items.map((c, i) => ({ c, i })).filter(({ c }) => c.units.ids.length)
      .map(({ c, i }) => [i, c.province, r.provinces.items[c.province].owner, c.units.ids.join(' ')]));
  const DIP = [0, 1, 2, 3, 4, 5]; // число: державы 0…5 (дипломатия)
  const rel = table('realm-relations', ['', ...DIP.map(String), 'казна'],
    DIP.map(a => [a, ...DIP.map(b => (a === b ? '—' : `${g.tribes[a].relation[b]}`)), g.tribes[a].jewel]));
  return `<h2>отряды Realm</h2>${units}<h2>дороги с отрядами</h2>${roads}<h2>города со стоянками</h2>${towns}<h2>отношения (relation)</h2>${rel}`;
}

export const realmUnitsView = {
  id: 'realm-units',
  title: 'Realm: отряды, дороги, отношения (таблицы)',
  render(el: HTMLElement, s: Session): void { el.innerHTML = realmTablesHtml(s.state); },
};
