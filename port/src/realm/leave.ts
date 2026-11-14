// Выход игрока из провинции — FUN_081fa220 (из FUN_081fa470 после цикла провинции) 📖: каждая постройка-выход (vslot 0x88:
// RoadStone_N/S/W/E — направления 0/1/2/3 (vslot 0x8c: N 0, S 1, W 2, E 3), Tent — 4) с людьми внутри: отряд племени
// владельца — к городу соседа в этом направлении (FUN_08128960) GoTown + Wait, у палатки — только Wait; люди постройки
// (workers, cBld_Tent::vslot57 — живые лидеры/одиночки, члены — если в той же постройке) — в отряд; пустой — удаляется;
// иначе пересчёт и стоянка в городе провинции. Палатка затем убирается из провинции (тип 0x34).

import { BUILDING_TYPES, type GameState, type Man, type SimContext } from '../core/index.ts';
import { CMD, alive, newCmd, newUnit } from './model.ts';
import { crossInDir } from './route.ts';
import { park, recount, countIn } from './units.ts';
import { realmCtx } from './daily.ts';

const EXITS: Readonly<Record<string, number>> = { RoadStone_N: 0, RoadStone_S: 1, RoadStone_W: 2, RoadStone_E: 3, Tent: 4 }; // число: vslot 0x8c cRoadBld_N/S/W/E, cBld_Tent
const STAY = 4; // число: направление «палатка» — только Wait

export function provinceLeave(s: GameState, prov: number, ctx: SimContext): void {
  const rc = realmCtx(s, ctx);
  const realm = s.save.game.realm, p = realm.provinces.items[prov];
  if (!p) return;
  const tents: number[] = [];
  p.buildings.forEach((b, bi) => {
    const dir = EXITS[BUILDING_TYPES[b.type] ?? ''];
    if (dir === undefined) return;
    if (dir === STAY) tents.push(bi);
    const tribe = p.owner;
    const next = dir === STAY ? -1 : crossInDir(realm, p.town, dir);
    const u = newUnit(tribe, dir === STAY ? newCmd(CMD.wait, -1) : newCmd(CMD.goTown, next));
    if (dir !== STAY) u.cmds.items.push(newCmd(CMD.wait, -1));
    const l = p.men[tribe];
    const inside = (m: Man) => m.building === b.index && alive(m);
    for (const g of [...l.groups]) {
      if (!inside(g.leader)) continue;
      l.groups.splice(l.groups.indexOf(g), 1);
      const stay = g.members.filter(m => !inside(m));
      g.members = g.members.filter(inside);
      for (const m of [g.leader, ...g.members]) { m.building = 0; countIn(u, m, rc.params); }
      u.men.groups.push(g);
      l.singles.push(...stay); // FUN_080a7870 — член не в постройке выходит из отряда ❓
    }
    for (const m of [...l.singles]) {
      if (!inside(m)) continue;
      l.singles.splice(l.singles.indexOf(m), 1);
      m.building = 0;
      countIn(u, m, rc.params);
      u.men.singles.push(m);
    }
    b.workers = [];
    b.menInside = 0;
    if (!u.men.groups.length && !u.men.singles.length) return;
    realm.realmUnits.items.push(u);
    recount(u, rc.params);
    park(rc, p.town, u);
    ctx.emit({ type: 'unitCreated', unit: realm.realmUnits.items.length - 1, tribe, province: prov });
  });
  for (const bi of tents.reverse()) p.buildings.splice(bi, 1);
}
