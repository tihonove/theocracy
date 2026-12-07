// Разведка: стройки и склады провинции (номер провинции — 2-й аргумент).
import { readFileSync } from 'node:fs';
import { loadGame, BUILDING_TYPES } from '../../../port/src/core/index.ts';
const s = loadGame(new Uint8Array(readFileSync(process.argv[2]!)));
const p = s.save.game.realm.provinces.items[Number(process.argv[3] ?? 25)]!;
console.log('day', s.save.game.realm.day);
for (const b of p.buildings) console.log(b.index, BUILDING_TYPES[b.type], 'uc', b.underConstruction, 'dem', b.unkB9, 'at', b.x, b.y, 'stock', b.stock.join('/'), 'need', b.needLeft.join('/'), 'as', b.assignedMen.map((v, c) => v ? `${c}:${v}` : '').filter(Boolean).join(','));
