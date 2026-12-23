// Порт с тем же сохранением: N суток (письма закрываются сразу) → владельцы, отношения игрока и обзор +0x40a30 по суткам.
//   node --import ./register.mjs port-days.ts in.tsg <суток> [after.tsg эталона] [суток за кадр] [команды JSON — первому кадру]
import { readFileSync } from 'node:fs';
import { loadGame, readSave, stepInPlace, type SaveData } from '../../../port/src/core/index.ts';
import { realmMods, selap, world } from '../../../port/tests/lib/realm.ts';

const [inp, days, after, per, cmds] = process.argv.slice(2);
const seen = (x: SaveData) => x.game.realm.provinces.items.map(p => p.unk40a30).join('');
const own = (x: SaveData) => x.game.realm.provinces.items.map(p => p.owner.toString(16)).join('');
const s = loadGame(new Uint8Array(readFileSync(inp)));
const mods = realmMods('realm=original,economy=original,ai=original,missions=original');
let last = '';
const show = (why: string) => { const l = `${own(s.save)} ${seen(s.save)} ${s.save.game.tribes[0].relation.slice(0, 6).join('')}`; if (l !== last) console.log(s.save.game.realm.day, l, why); last = l; };
show('файл');
stepInPlace(s, { dtUs: 0, commands: JSON.parse(cmds ?? '[]') }, mods, selap(), world());
show('первый кадр');
const to = s.save.game.realm.day + Number(days);
while (s.save.game.realm.day < to && s.flow === 'playing') {
  s.timer.locks = 0;
  for (let dtUs = s.save.game.realm.msPerDay * 1000 * Number(per ?? 1); ; dtUs = 0) { // число: мс → мкс
    const ev = stepInPlace(s, { dtUs }, mods, selap(), world());
    show(ev.filter(e => ['diplomacyLetter', 'provinceOwner', 'outcome', 'missionInfo'].includes(e.type)).map(e => JSON.stringify(e).slice(0, 90)).join(' '));
    if (!s.dayRest?.letter) break;
  }
}
console.log('сутки', s.save.game.realm.day, s.flow);
if (after) {
  const o = readSave(new Uint8Array(readFileSync(after)));
  console.log('порт  ', s.save.game.realm.day, own(s.save), seen(s.save)); console.log('эталон', o.game.realm.day, own(o), seen(o));
}
