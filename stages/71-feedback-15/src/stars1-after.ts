// Этап 71, замечание 40: кадры порта «до / после» правки вида Stars1 (port/src/app/magic-view.ts stars1Sprites) — без браузера.
//   cd stages/71-feedback-15/src && node --import ./register.mjs stars1-after.ts [fan|near|human]
// fan   — состояние каталога built/magic-stars1-fan (три жреца звёзд, враги — мечники), каждому жрецу приказ cast 13 по врагу (126,241);
// near  — built/magic-stars1-near (один жрец, враг в двух клетках);
// human — сохранение человека work/human-saves/save02.tsg, провинция 25: четыре жреца звёзд 789, 1685, 1734, 904 у (110…111, 318…320);
//         врагов в сохранении нет — ставятся три «консольных» всадника испанцев (племя 6, Lovas; states/built/magic.ts addMan, как
//         `man lovas 6 1` эталона) в HUMAN_FOES (одиночный враг племени 1 при входе сразу сдаётся по перевесу — испанцы не сдаются),
//         всем четырём — cast 13 по первому.
// Кадр — экран провинции (вид 0, без панели, туман как в игре), камера — середина «жрец → цель» первого объекта Stars1.
//   after-tNNN.png  — как рисует порт теперь (ufoSprites → stars1Sprites: звёзды с delay ≥ 0 в своих точках);
//   before-tNNN.png — правка выключена флагом здесь: спрайты звёзд заменены прежним одним spellSprite в posX/posY объекта.
// Выход — work/71-feedback-15/after/<случай>/.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { menOf, type Man } from '../../../port/src/core/index.ts';
import { buildCatalog, type StateSource } from '../../../port/src/lab/catalog.ts';
import { parseAddress } from '../../../port/src/lab/address.ts';
import { openSession } from '../../../port/src/lab/session.ts';
import { readOracleDescs, workFileStatus } from '../../../port/src/lab/node/work-plugin.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { AppSession } from '../../../port/src/app/session.ts';
import { provinceLabScreen } from '../../../port/src/app/lab-views.ts';
import { spellSprite } from '../../../port/src/app/magic-view.ts';
import { paintProvinceScreen } from '../../../port/src/view/province/index.ts';
import { createFrame } from '../../../port/src/view/index.ts';
import { framePng } from '../../../port/src/view/node/png.ts';
import { addMan } from '../../../port/states/built/magic.ts';

const kind = process.argv[2] ?? 'fan';
const W = join(homedir(), 'workspace/theocracy/work');
const OUT = join(W, '71-feedback-15/after', kind);
const HUMAN = join(W, 'human-saves');
mkdirSync(OUT, { recursive: true });
const PROV = 25, STARS1 = 13, STEP = 2, LAST = 140; // число: провинция, номер cSpell_Stars1, шаг кадров, тактов
const HUMAN_PRIESTS = [789, 1685, 1734, 904]; // число: жрецы звёзд save02, провинция 25 (stars1-human-scan.ts)
const HUMAN_FOES = [[119, 319], [119, 321], [120, 320]] as const; // число: клетки врагов — ≈ 8 клеток людей правее жрецов (своё, для показа)
const SPAIN = 6, DIR_LEFT = 6; // число: племя испанцев; направление cMan+0xf7 — влево
const FOE_AT = kind === 'near' ? { x: 120, y: 240 } : { x: 126, y: 241 }; // число: враг-цель состояний каталога
const SUN5 = 'data/spell/sun5.sp0';

const files = diskFiles();
const src: StateSource = {
  files,
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: n => (existsSync(join(HUMAN, n)) ? new Uint8Array(readFileSync(join(HUMAN, n))) : null),
};
const humanSaves = kind === 'human' ? ['save02.tsg'] : [];
const cat = buildCatalog(readOracleDescs(), humanSaves);
const state = kind === 'human' ? 'human/save02.tsg' : `built/magic-stars1-${kind}`;
const s = await openSession(cat, src, parseAddress(`view=magic&state=${state}&modules=combat=original,magic=original&cmd=enterProvince:province=${PROV}&t=0`));
const p = s.state.save.game.realm.provinces.items[PROV];
const all = (): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
let priests: Man[], foe: Man;
if (kind === 'human') {
  priests = all().filter(m => HUMAN_PRIESTS.includes(m.index));
  [foe] = HUMAN_FOES.map(([x, y]) => addMan(s.state, s.params, p, 'Lovas', SPAIN, x, y, DIR_LEFT));
} else {
  priests = all().filter(m => m.tribe === 0 && m.sphere === 2); // число: сфера Stars
  foe = all().find(m => m.tribe === 1 && m.x === FOE_AT.x && m.y === FOE_AT.y)!;
}
console.log(`${kind}: жрецы ${priests.map(m => `${m.index}(${m.x},${m.y})`).join(' ')}, враг ${foe.index}(${foe.x},${foe.y})`);
s.step(); // enterProvince
for (const pr of priests) await s.send({ type: 'cast', tribe: 0, province: PROV, caster: pr.index, spell: STARS1, target: foe.index });
const app = await AppSession.open(files);
await app.res.load([SUN5, 'data/spell/sun5.raw']);
let cam: { x: number; y: number } | null = null, n = 0;
const log: unknown[] = [];
for (let t = 1; t <= LAST; t++) {
  s.step();
  const sp = (p.magic?.spells ?? []).filter(x => x.no === STARS1);
  const first = sp.find(x => x.phase >= 1); // число: фаза 1 — EndConc: startX/targetX известны
  if (!cam && first) cam = { x: ((first.startX + first.targetX) >> 1) - 300, y: ((first.startY + first.targetY) >> 1) - 250 }; // число: середина окна карты
  if (!cam || t % STEP) continue;
  const base = await provinceLabScreen(app, s.state, { prov: PROV, v: 0, panel: 0, x: cam.x, y: cam.y });
  const after = createFrame(); paintProvinceScreen(after, app.res, base, app.params);
  const oldMissiles = [...base.missiles.filter(m => !(m.file === SUN5 && m.onCell)), ...sp.map(x => spellSprite(x)).filter(x => x !== null)];
  const before = createFrame(); paintProvinceScreen(before, app.res, { ...base, missiles: oldMissiles }, app.params);
  const tag = `t${String(t).padStart(3, '0')}`;
  writeFileSync(join(OUT, `after-${tag}.png`), framePng(after));
  writeFileSync(join(OUT, `before-${tag}.png`), framePng(before));
  log.push({ t, spells: sp.map(x => ({ caster: x.caster, phase: x.phase, frame: x.frame, start: [x.startX, x.startY], target: [x.targetX, x.targetY],
    shown: ((x.data.delay as number[] | undefined) ?? []).filter(d => d >= 0).length })), sprites: base.missiles.filter(m => m.file === SUN5).length });
  n++;
}
writeFileSync(join(OUT, 'frames.json'), JSON.stringify(log));
console.log(`${kind}: кадров ${n} → ${OUT}`);
