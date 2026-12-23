// Что делает порт с тем же сохранением: N суток → события писем и отношения (ожидание для съёмки и сверка после неё).
//   node --import ./register.mjs port-days.ts in.tsg <суток> [after.tsg эталона]
import { readFileSync } from 'node:fs';
import { loadGame, readSave, stepInPlace } from '../../../port/src/core/index.ts';
import { realmMods, selap, world } from '../../../port/tests/lib/realm.ts';
import { aiView } from '../../../port/tests/lib/ai-oracle.ts';
import { diff, show } from '../../../port/tests/lib/realm-oracle.ts';

const [inp, days, after] = process.argv.slice(2);
const s = loadGame(new Uint8Array(readFileSync(inp)));
const mods = realmMods('realm=original,economy=original,ai=original,missions=original');
s.timer.locks = 0;
const to = s.save.game.realm.day + Number(days);
while (s.save.game.realm.day < to && s.flow === 'playing') {
  const day = s.save.game.realm.day;
  // письмо прерывает сутки и запирает время (часть 2): остаток — нулевыми тактами, затем замки снять, как кнопка Pause
  for (let dtUs = s.save.game.realm.msPerDay * 1000; ; dtUs = 0) { // число: мс → мкс
    for (const e of stepInPlace(s, { dtUs, commands: [] }, mods, selap(), world()))
      if (['diplomacyLetter', 'outcome', 'unhandled', 'days', 'paused'].includes(e.type)) console.log(day, s.save.game.realm.day, 'замков', s.timer.locks, JSON.stringify(e));
    if (!s.dayRest?.letter) break;
  }
  if (s.save.game.realm.day < to) s.timer.locks = 0;
}
console.log('день', s.save.game.realm.day, 'замков времени', s.timer.locks);
if (after) {
  const o = readSave(new Uint8Array(readFileSync(after)));
  console.log('расхождения со снимком эталона:', show(diff(aiView(s.save), aiView(o)), 12) || 'нет');
  const seen = (x: any) => x.game.realm.provinces.items.map((p: any) => p.unk40a30).join('');
  console.log('обзор +0x40a30 порт  ', seen(s.save)); console.log('обзор +0x40a30 эталон', seen(o));
}
