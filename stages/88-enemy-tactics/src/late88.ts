// Этап 88: старт сцены «автовход по брифингу» (миссии 4 и 10 этапа 28): before.tsg → сутки порта до дня перед брифингом → .tsg.
// Грузят его и эталон, и порт: люди у обеих сторон одинаковы (в записи этапа 28 на входе в 38 — 3 раба разницы, рождения до входа).
//   node --import ./register.mjs late88.ts <before.tsg> <выход.tsg> <сутки>
import { readFileSync, writeFileSync } from 'node:fs';
import { loadGame, saveGame, stepInPlace } from '../../../port/src/core/index.ts';
import { playMods, playWorld } from '../../../port/tests/playthrough/lib/play.ts';
import { selapParams } from '../../../port/tests/lib/economy-oracle.ts';
const [src, dst, day] = process.argv.slice(2);
const s = loadGame(new Uint8Array(readFileSync(src))), world = await playWorld(s, []);
while (s.save.game.realm.day < +day) { s.timer.locks = 0; stepInPlace(s, { dtUs: s.save.game.realm.msPerDay * 1000, commands: [] }, playMods(), selapParams(), world); } // число: мс → мкс
if (s.screen.kind === 'province') throw new Error('уже в провинции');
writeFileSync(dst, saveGame(s));
console.log(`сутки ${s.save.game.realm.day}, экран ${s.screen.kind}`);
