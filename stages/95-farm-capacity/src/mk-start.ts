// Этап 95: старт записи эталона «capacity из файла» (oracle95.py). Подмостки: старт сцены enter этапа 93 (в провинции 41 — постройки
// почти всех типов), у КАЖДОЙ постройки мира capacity = 7000 + номер типа — число, которого нет в selap.txt. После Load видно, какой
// тип берёт вместимость из selap, а какой оставляет число файла. Пишет .tsg кодеком порта.
//   cd stages/95-farm-capacity/src && node --no-deprecation --import ./register.mjs mk-start.ts
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { BUILDING_TYPES, loadGame, saveGame } from '../../../port/src/core/index.ts';

const W = `${homedir()}/workspace/theocracy/work`, OUT = `${W}/95-farm-capacity/load`;
const MARK = 7000; // число: метка — вместимости такой нет ни у одного типа
const s = loadGame(new Uint8Array(readFileSync(`${W}/93-spain-ruins/enter/start.tsg`)));
const types = new Set<number>();
for (const p of s.save.game.realm.provinces.items) for (const b of p.buildings) { b.capacity = MARK + b.type; types.add(b.type); }
mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/start.tsg`, saveGame(s));
console.log(`типов ${types.size} из ${BUILDING_TYPES.length}; нет:`, BUILDING_TYPES.filter((_, i) => !types.has(i)).join(' ') || '—');
