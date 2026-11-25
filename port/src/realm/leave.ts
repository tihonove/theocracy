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
const VOID = 0xffff, LEFT_BUILDING = 2, POS_HIGH = 0xf0; // число: место (−1, −1) как u16; voidPosReason 2 «вышел из постройки»; +0xf8 без подклетки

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
    // vslot57 (cBld_Tent::vslot57 0x827b0f0): обход слотов людей постройки по порядку (tPtrStorage — порядок входа), живой
    // командир или одиночка — в отряд (FUN_08147b60), командир — с подчинёнными в той же постройке; выход из постройки
    // вне реального режима — cProvince::vslot36 0x81d2ca0: voidPosReason 2, место (−1, −1), подклетка 0 📖 ✅ c0.tsg
    // эталона (порядок одиночек отряда — порядок входа в лагерь; x = y = 0xffff, voidPosReason 2)
    const out = (m: Man) => { m.building = 0; m.x = VOID; m.y = VOID; m.voidPosReason = LEFT_BUILDING; m.unk100 = 0; m.unkF8 &= POS_HIGH; countIn(u, m, rc.params); };
    // порядок — слоты постройки; люди «в постройке» без слота (состояния, собранные кодом) — следом, в порядке списков ❓
    const listed = [...l.groups.map(g => g.leader), ...l.singles].filter(m => m.building === b.index).map(m => m.index);
    for (const idx of [...b.workers, ...listed.filter(i => !b.workers.includes(i))]) {
      const g = l.groups.find(x => x.leader.index === idx);
      if (g) {
        if (!inside(g.leader)) continue;
        l.groups.splice(l.groups.indexOf(g), 1);
        const stay = g.members.filter(m => !inside(m));
        g.members = g.members.filter(inside);
        for (const m of [g.leader, ...g.members]) out(m);
        u.men.groups.push(g);
        l.singles.push(...stay); // FUN_080a7870 — член не в постройке выходит из отряда ❓
        continue;
      }
      const m = l.singles.find(x => x.index === idx);
      if (!m || !inside(m)) continue;
      l.singles.splice(l.singles.indexOf(m), 1);
      out(m);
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
