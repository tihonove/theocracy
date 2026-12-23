// Обзор и отряды в сохранениях: node --import ./register.mjs peek.ts a.tsg…
import { readFileSync } from 'node:fs';
import { loadGame, readSave, updateKnownProvinces } from '../../../port/src/core/index.ts';
for (const f of process.argv.slice(2)) {
  const s = readSave(new Uint8Array(readFileSync(f))), r = s.game.realm, seen = () => r.provinces.items.map(p => p.unk40a30).join('');
  const was = seen();
  const units = r.realmUnits.items.map(u => `${u.fields[4]}:${u.fields[0] - 1}${u.id ? '' : '~'}`).join(' '); // число: поля отряда — племя, провинция
  updateKnownProvinces(s);
  console.log(f.split('/').slice(-3).join('/'), r.day, r.provinces.items.map(p => p.owner.toString(16)).join(''), was, seen() === was ? '= пересчёту' : `≠ ${seen()}`, '|', units, '|', s.game.tribes[0].relation.slice(0, 6).join(''));
}
void loadGame;
