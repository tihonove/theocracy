// Старт досъёмки «смена владельца провинции» (Province_ChangeOwner 0x81d6570, кусок З2): из battles/B1/start.tsg (свой
// мечник №280 в провинции 25, у игрока одна провинция) игроку отдаётся ещё одна — провинция племени 1 без людей (первая
// по номеру: владелец 0, её здания — племени 0). Зачем: после потери провинции 25 у игрока остаётся провинция, и
// Realm_CheckGameEnd не кончает партию — можно сохранить after.tsg (драгоценности, здания, владелец). Доля драгоценностей
// при смене владельца — jewel/число провинций старого владельца, поэтому у игрока их 2. Пишет кодеком порта (writeSave —
// побайтно как эталон, этап 5). Первая попытка (провинция 25 чужая, свой внутри) не годится: в чужую провинцию с Realm
// правым кликом не войти.
//   node --import ./register.mjs owner_save.ts <вход.tsg> <выход.tsg>
import { readFileSync, writeFileSync } from 'node:fs';
import { readSave, writeSave } from '../../../port/src/core/save/index.ts';

const d: any = readSave(new Uint8Array(readFileSync(process.argv[2])));
const g = d.game;
const count = () => [0, 1].map(t => g.realm.provinces.items.filter((x: any) => x.owner === t).length);
const before = { jewel: g.tribes.map((t: any) => t.jewel), provinces: count() };
const y = g.realm.provinces.items.findIndex((x: any, i: number) => i !== 25 && x.owner === 1 && x.men.every((l: any) => !l.groups.length && !l.singles.length));
const q = g.realm.provinces.items[y];
q.owner = 0;
for (const b of q.buildings) b.tribe = 0;
writeFileSync(process.argv[3], writeSave(d));
console.log(JSON.stringify({ before, given: y, after: { jewel: g.tribes.map((t: any) => t.jewel), provinces: count() } }));
