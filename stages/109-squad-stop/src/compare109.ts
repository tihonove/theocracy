// Этап 109: сохранения для сравнения порта с оригиналом глазами → ~/compare-109/. Сцены: big.tsg записей эталона (отряд 280 + 17) без врага
// и с 4 мечниками племени 8. Племя 8 — чтобы враг стоял: на врага племён 0…7 вход в провинцию заводит боевой ИИ (SetupBattleAI 0x8060ec0),
// тот переставляет людей и сразу ведёт их в атаку. Ближний враг — в (139, 245): из клеток состояния s109-foe-near он сам нападает до марша. Снять это в самом оригинале нельзя: с врагом в провинции выход в Realm открывает окно выхода из боя.
//   node --import ./stages/109-squad-stop/src/alias.ts stages/109-squad-stop/src/compare109.ts          (из корня worktree)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { loadGame, menOf, saveGame, withTitle } from '../../../port/src/core/index.ts';
import { selapParams } from '../../../port/tests/lib/economy-oracle.ts';
import { workDir } from '../../../port/tests/lib/data.ts';
import { tribeMan } from '../../../port/states/built/combat.ts';

const OUT = process.argv[2] ?? join(homedir(), 'compare-109');
const TRIBE = 8;
const SCENES: [string, string, [number, number][]][] = [
  ['save00.tsg', 's109-march', []],
  ['save01.tsg', 's109-foe-far', [[145, 247], [145, 249], [146, 249], [146, 247]]],
  ['save02.tsg', 's109-foe-near', [[139, 245], [139, 247], [140, 247], [140, 245]]],
];
mkdirSync(OUT, { recursive: true });
for (const [file, title, foes] of SCENES) {
  const s = loadGame(new Uint8Array(readFileSync(join(workDir(), '109-squad-stop/oracle/big.tsg'))));
  const p = s.save.game.realm.provinces.items[25];
  for (const [x, y] of foes) tribeMan(s, selapParams(), p, 'Swordsman', TRIBE, x, y, 6);
  s.save = withTitle(s.save, title);
  const b = saveGame(s);
  writeFileSync(join(OUT, file), b);
  const r = loadGame(b).save.game.realm.provinces.items[25];
  console.log(file, title, b.length, 'отряд', r.men[0].groups.map(g => [g.leader.index, g.members.length]), 'враги', r.men[TRIBE] ? menOf(r.men[TRIBE]).map(m => [m.index, m.x, m.y, m.cur, m.dir]) : []);
}
