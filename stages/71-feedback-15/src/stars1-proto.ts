// Этап 71, замечание 40: прототип правки вида Stars1 (без правки port/) и кадры порта «до / после» в кадрах скриншотов эталона.
//   cd stages/71-feedback-15/src && node --import ./register.mjs stars1-proto.ts [сцена=stars1x3]
// Порт ведёт сцену эталона кадр в кадр (как stars-exact.ts), на кадрах f1…f2 каждого скриншота эталона (shots.jsonl) рисует
// экран провинции с камерой эталона (viewX/viewY из trace.jsonl, вид 0, без боковой панели, как скриншот):
//   before-<v>-f<f>.png — как сейчас (магия: один sun5.sp0 в posX/posY объекта = у жреца);
//   after-<v>-f<f>.png  — по cSpell_Stars1::vslot9 0x8266fa0: в фазах 2–3 для каждой из 50 звёзд с delay ≥ 0 — sun5.sp0
//     кадр (delay mod animFrames) в точке звезды (px, py), сложение (+0x40), палитра sun5.raw (DAT_086703fc). Проверка клетки
//     карты под звездой ((клетка+4) & 0x1fff ≠ 0) в прототипе — только границы карты ❓.
// Кадры — work/71-feedback-15/proto/<сцена>/.
// После правки port/ (этап 71, stars1Sprites в port/src/app/magic-view.ts): с флагом --port «после» рисует сам порт (ufoSprites), «до» —
// правка выключена здесь (звёзды заменены прежним одним spellSprite в posX/posY); кадры — work/71-feedback-15/after/<сцена>/.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { loadScene } from '../../../port/tests/lib/magic-exact.ts';
import { portEnter, portFrame, portFrameNo } from '../../../port/tests/lib/rng-battles.ts';
import { applySpawn } from '../../../port/src/lab/magic-exact.ts';
import { ctxOf } from '../../../port/tests/lib/economy.ts';
import { selapParams } from '../../../port/tests/lib/economy-oracle.ts';
import { AppSession } from '../../../port/src/app/session.ts';
import { provinceLabScreen } from '../../../port/src/app/lab-views.ts';
import { paintProvinceScreen, type MissileSprite } from '../../../port/src/view/province/index.ts';
import { createFrame as newFrame } from '../../../port/src/view/index.ts';
import { framePng } from '../../../port/src/view/node/png.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import type { ActiveSpell } from '../../../port/src/magic/index.ts';
import { spellSprite } from '../../../port/src/app/magic-view.ts';

const PORT = process.argv.includes('--port');
const name = process.argv.slice(2).find(a => !a.startsWith('--')) ?? 'stars1x3';
const W = join(homedir(), 'workspace/theocracy/work/71-feedback-15');
const dir = join(W, 'spells', name), OUT = join(W, PORT ? 'after' : 'proto', name);
mkdirSync(OUT, { recursive: true });
const STARS1 = 13, SUN5 = 'data/spell/sun5.sp0', SUN5_RAW = 'data/spell/sun5.raw';

/** Спрайты звёзд объекта Stars1 — cSpell_Stars1::vslot9 0x8266fa0. */
function starSprites(sp: ActiveSpell): MissileSprite[] {
  if (sp.phase < 2 || sp.phase > 3) return []; // +0x3c4: 1 < фаза < 4
  const px = sp.data.px as number[], py = sp.data.py as number[], d = sp.data.delay as number[];
  const out: MissileSprite[] = [];
  for (let i = 0; i < px.length; i++) {
    if (d[i] < 0) continue; // +0x6f8 + 4i < 0 — ещё не рисуется
    out.push({ file: SUN5, frame: (d[i] >>> 0) % sp.animFrames, x: px[i], y: py[i], pal: SUN5_RAW, mode: 'add' });
  }
  return out;
}

const sc = loadScene(name, {}, dir);
const shots = readFileSync(join(dir, 'shots.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as { f1: number; f2: number; file?: string });
const want = new Map<number, string>();
for (const s of shots) if (s.file && s.f1 < s.f2) for (let f = s.f1; f <= s.f2; f++) want.set(f, s.file.replace(/^shots\/|\.png$/g, ''));
const cams = new Map(sc.trace.map(r => [r.f, (r as unknown as { prov: { viewX: number; viewY: number } }).prov]));
const files = diskFiles();
const app = await AppSession.open(files);
const p = await portEnter({ dir: sc.dir, prov: sc.prov, calls: sc.calls, trace: [], start: sc.start });
const last = sc.trace.at(-1)!.f - 1;
let n = 0;
for (;;) {
  const f = portFrameNo(p.s);
  if (f < 0 || f > last) break;
  for (const sp of sc.spawns) if (sp.frame === f) applySpawn(p.s, sc.prov, sp, ctxOf(p.s, selapParams()));
  const v = want.get(f), cam = cams.get(f) ?? [...cams.values()].at(-1)!;
  const spells = p.s.save.game.realm.provinces.items[sc.prov]!.magic?.spells ?? [];
  if (v && spells.some(x => x.no === STARS1 && x.phase >= 2)) {
    const base = await provinceLabScreen(app, p.s, { prov: sc.prov, v: 0, panel: 0, x: cam.viewX, y: cam.viewY });
    await app.res.load([SUN5, SUN5_RAW]);
    const before = newFrame(), after = newFrame();
    if (PORT) {
      paintProvinceScreen(after, app.res, base, app.params);
      const old = [...(base.missiles ?? []).filter(m => !(m.file === SUN5 && m.onCell)), ...spells.filter(x => x.no === STARS1).map(x => spellSprite(x)).filter(x => x !== null)];
      paintProvinceScreen(before, app.res, { ...base, missiles: old }, app.params);
    } else {
      paintProvinceScreen(before, app.res, base, app.params);
      // после: убрать одиночный sun5 у жрецов (Sun5 в сцене нет — все sun5.sp0 — от Stars1), добавить звёзды по порядку объектов
      paintProvinceScreen(after, app.res, { ...base, missiles: [...(base.missiles ?? []).filter(m => m.file !== SUN5), ...spells.filter(x => x.no === STARS1).flatMap(starSprites)] }, app.params);
    }
    writeFileSync(join(OUT, `before-${v}-f${f}.png`), framePng(before));
    writeFileSync(join(OUT, `after-${v}-f${f}.png`), framePng(after));
    n++;
  }
  if (f === last) break;
  portFrame(p);
}
console.log(`${name}: кадров ${n} → ${OUT}`);
