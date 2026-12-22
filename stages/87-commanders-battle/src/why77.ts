// Этап 87 (А): почему у этапа 77 правый щелчок по врагу дал «идти» (oracle77b atk/boxatk). Клетки целей: тип клетки карты
// (лес — +0xe8, hideTime: Man_IsVisibleToPlayer 0x8099a30 → 2 «не виден» у врага в лесу, пока его не «засветили» +0xe4) и
// видимость игроку на кадре щелчка (boxatk — кадр 189: порт = эталону по клеткам до 372, этап 77).
//   node --import ./stages/87-commanders-battle/src/alias.ts stages/87-commanders-battle/src/why77.ts
import { readFileSync } from 'node:fs';
import { loadGame, PROVINCE_FRAME_US, stepInPlace, menOf } from '../../../port/src/core/index.ts';
import { mapByteAt } from '../../../port/src/combat/grid.ts';
import { liveOf } from '../../../port/src/combat/live.ts';
import { playMods, playWorld } from '../../../port/tests/playthrough/lib/play.ts';
import { selap } from '../../../port/tests/lib/economy.ts';
const s = loadGame(new Uint8Array(readFileSync(`${process.env.HOME}/workspace/theocracy/work/human-saves/save07.tsg`)));
const world = await playWorld(s, [35]);
const mods = playMods();
stepInPlace(s, { dtUs: 0, commands: [{ type: 'enterProvince', province: 35 }] }, mods, selap(), world);
const t = world.terrain(35, true);
const map = { W: t.w, H: t.h, map: t.flags };
for (const [x, y, who] of [[26, 193, 'atk #9089 (кадр 2042)'], [20, 184, 'atk #9192'], [94, 190, 'boxatk #9136 (кадр 189)']] as const)
  console.log(`${who}: клетка (${x}, ${y}) — тип ${mapByteAt(map, x, y)} (3 — лес)`);
const fr = () => (s.screen as { frames: number }).frames;
while (fr() < 189) stepInPlace(s, { dtUs: PROVINCE_FRAME_US }, mods, selap(), world);
const P = s.save.game.realm.provinces.items[35];
for (const l of P.men) if (l) for (const m of menOf(l)) if (m.index === 9136 || m.index === 9089) {
  const lv = liveOf(m) as unknown as { hide?: { hideTime: number; revealTime: number } };
  console.log(`кадр 189 #${m.index} (${m.x}, ${m.y}) тип клетки ${mapByteAt(map, m.x, m.y)} hide ${JSON.stringify(lv.hide ?? null)}`);
}
