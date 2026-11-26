// Консоль эталона в сценариях звука (подмостки, как у этапов 8 и 9): mannaking N — мана всех сфер племени игрока; man <каста>
// <племя> <n> — человек под указателем (клетка людей под точкой экрана при камере вида), createMan экономики с причиной 3
// (стоит) — как tests/lib/battles.ts spawnDue. Не логика порта — только постановка сценария.
import type { AppSession } from '../../src/app/session.ts';
import { createMan } from '../../src/economy/index.ts';
import { manCellUnder, mapWindow } from '../../src/view/province/index.ts';
import { ctxOf } from '../lib/economy.ts';
import { selapParams } from '../lib/economy-oracle.ts';

const CASTE: Record<string, number> = { swordsman: 26, stone: 4, knight: 17, slave: 25 }; // число: номера каст (CASTES этапа 2): Swordsman, Stonewarrior, Lovas, Slave
/** Клетка, куда консоль эталона ставит человека для точки экрана, — по записям этапов 8 и 9 (те же сохранения, та же камера
 *  входа 3549,1978): battles B1 (500,470) → (126,241); spells c-moon1 (600,470) → (129,240), (625,470) → (130,241) ✅. Расчёт
 *  «клетка людей под точкой» порта даёт y на 1–2 больше — правило консоли (editor `man`) не разобрано ❓. */
const AT: Record<string, [number, number]> = { '500,470': [126, 241], '600,470': [129, 240], '625,470': [130, 241] };
/** Клетка карты, куда консоль `dragon` (cProvinceShell, «Adding Dragon to province.») ставит дракона для точки экрана, — по записи
 *  console-25 этапа 23 (stages/23-mechanics/out/records/dragon-console-25.json: место (3792, 2150) = клетка карты (39, 72) по
 *  FUN_08176b70) ✅; та же камера входа, что у soundlog `dragon`. */
const DRAGON_AT: Record<string, [number, number]> = { '250,230': [39, 72] };
const REASON_STAND = 3; // число: причина появления 3 — стоит (createMan, battles.ts)

export function oracleConsole(app: AppSession, cmd: string, at: { x: number; y: number }): void {
  const s = app.game!.state, a = cmd.trim().split(/\s+/);
  const tribe0 = s.save.game.playerTribe;
  if (a[0] === 'mannaking') { s.save.game.tribes[tribe0].mana = new Array(5).fill(Number(a[1])); return; } // число: 5 сфер
  if (a[0] === 'man') {
    const c = app.shell.prov!, p = s.save.game.realm.provinces.items[app.shell.province!];
    const k = AT[`${at.x},${at.y}`], u = manCellUnder(at, c.view, mapWindow(c.panel));
    const cell = k ? { x: k[0], y: k[1] } : u;
    for (let i = 0; i < Number(a[3] ?? 1); i++) {
      const m = createMan(s, p, CASTE[a[1]], Number(a[2]), REASON_STAND, ctxOf(s, selapParams()));
      m.x = cell.x; m.y = cell.y;
    }
    return;
  }
  if (a[0] === 'dragon') { // команда ядра dragonSpawn (шов миссии → бой, этап 23) — в начале следующего такта
    const k = DRAGON_AT[`${at.x},${at.y}`];
    if (!k) throw new Error(`консоль dragon: клетка для (${at.x}, ${at.y}) не снята`);
    app.game!.runner.send({ type: 'dragonSpawn', province: app.shell.province!, x: k[0], y: k[1] });
    return;
  }
  throw new Error(`консоль: ${cmd}`);
}
