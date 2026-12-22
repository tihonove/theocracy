// Этап 88: сборка сцены вторжения — сохранение человека + поход из своей провинции в провинцию ИИ (команда march, сутки Realm
// порта до прихода к точке входа) → .tsg родного формата; его грузят и эталон (oracle88.py), и порт (сверка).
//   node --import ./register.mjs build.ts <вход.tsg> <выход.tsg> <откуда> <куда> <сколько> [ids через запятую]
import { readFileSync, writeFileSync } from 'node:fs';
import { loadGame, saveGame, stepInPlace, CASTES, menOf } from '../../../port/src/core/index.ts';
import { playMods, realmWorld } from '../../../port/tests/playthrough/lib/play.ts';
import { selapParams } from '../../../port/tests/lib/economy-oracle.ts';
const [src, dst, from, to, count, ids] = process.argv.slice(2);
const s = loadGame(new Uint8Array(readFileSync(src)));
const g = s.save.game, P = g.realm.provinces.items, mods = playMods(), world = realmWorld();
const step = (c: object[], dtUs: number) => stepInPlace(s, { dtUs, commands: c as never }, mods, selapParams(), world);
const ent = () => P[+to].enterPositions.map((e, i) => ({ i, x: e.x, y: e.y, men: menOf(e.men), groups: e.men.groups.length })).filter(e => e.men.some(m => m.tribe === g.playerTribe));
const day0 = g.realm.day;
const list = P[+from].men[g.playerTribe];
console.log('отряды откуда:', list.groups.filter(x => x.members.length > 1).map(x => `${x.leader.index}:${CASTES[x.leader.caste]}+${x.members.length}`).join(' '));
const ev = step([{ type: 'march', tribe: g.playerTribe, from: +from, to: +to, count: +count, ...(ids ? { men: ids.split(',').map(Number) } : {}) }], 0);
console.log(ev.map(e => JSON.stringify(e)).join(' ').slice(0, 400));
let n = 0;
while (!ent().length && n++ < 4000) { s.timer.locks = 0; step([], g.realm.msPerDay * 1000); } // число: мс → мкс; сутки на такт
const e = ent();
if (!e.length) { console.log('не дошли', g.realm.day - day0, JSON.stringify(g.realm.realmUnits.items.at(-1)?.cmds)); process.exit(1); }
const by: Record<string, number> = {};
for (const m of e[0].men) by[CASTES[m.caste]] = (by[CASTES[m.caste]] ?? 0) + 1;
const own = P[+to].owner;
console.log(JSON.stringify({ days: g.realm.day - day0, day: g.realm.day, owner: own, army: g.empireAI[own]?.provinces[+to]?.army, entry: e.map(x => [x.i, x.x, x.y, x.men.length, x.groups]), by, underAttack: P[+to].underAttack }));
writeFileSync(dst, saveGame(s));
