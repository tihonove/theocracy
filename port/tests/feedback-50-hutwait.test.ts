// Этап 50, реализатор К, п. 10 (stages/50-province-enter-2/out/feedback-10.md): солдат в чужой постройке выходит сам.
// Сценарий против записи эталона c/hut-wait (этап 39: новая партия, рамка march — 41 воин, правый щелчок по хижине 462, 45 с,
// Escape). Выжимка эталона — stages/50-province-enter-2/out/hut-wait-events.json (входы и выходы хижины 462 по кадрам: человек,
// клетка после), направления людей перед приказом — out/hut-wait-dirs.json (кадр 2003 трассы: переминание до приказа тратит ГСЧ,
// а ГСЧ порта к кадру приказа другой — направления берём из записи). Обе выжимки в git: тест идёт и без work/.
// Звенья (все 📖, ✅ этой записью):
//   cMan::Process, человек в постройке → FUN_081b4140 «может ли остаться» (stay.ts) → нет — приказ «выйти» (frame.ts inBuilding);
//   TryStep: вход в постройку (vslot35 = 1) — шаг идёт, анимация ходьбы доигрывает внутри (move.ts tryStep → true);
//   выход — cProvince::vslot36 → FUN_081b4360 места выхода типа (шов SimContext.leavingPos, economy/place.ts leavingPos) и
//   FUN_0809c070 «отойти» стоящему на первом занятом месте (orders.ts pushAside).
import { bldDiffs, showBld } from './lib/bld-fields.ts';
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import { menOf, readSave, type Man, type Province } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import type { TextButton } from '../src/view/index.ts';
import { workDir } from './lib/data.ts';

const files = diskFiles();
type Pt = { x: number; y: number };
const FRAME = 83_334; // число: кадр провинции, мкс
const HOME = 25, HUT = 462; // число: Halls of Freedom, хижина записи
const KEY_ESC = 1, KEY_ENTER = 0x48; // число: eKeyCode Escape, Return
const MARCH: [Pt, Pt] = [{ x: 25, y: 185 }, { x: 310, y: 375 }]; // число: рамка march.txt эталона
const F_ORDER = 2004, F_EXIT = 3370; // число: кадр трассы, где приказ исполнен (у всех 41 mode 1), и кадр выхода (Escape)
const OUT = join(__dirname, '../../stages/50-province-enter-2/out');
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
function click(app: AppSession, p: Pt, button = 0) { app.input({ kind: 'move', ...p }); app.tick(0); app.input({ kind: 'down', ...p, button }); app.tick(0); app.input({ kind: 'up', ...p, button }); app.tick(0); }
function drag(app: AppSession, a: Pt, b: Pt) { app.input({ kind: 'move', ...a }); app.tick(0); app.input({ kind: 'down', ...a, button: 0 }); app.tick(0); app.input({ kind: 'move', ...b }); app.tick(0); app.input({ kind: 'up', ...b, button: 0 }); app.tick(0); }
const prov = (app: AppSession): Province => app.game!.state.save.game.realm.provinces.items[HOME];
const allMen = (p: Province): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
const log = (s: string) => process.stderr.write(`\n${s}\n`);

type Ev = { f: number; man: number; kind: 'in' | 'out'; x: number; y: number };
const oracleEvents = (): Ev[] => (JSON.parse(readFileSync(join(OUT, 'hut-wait-events.json'), 'utf8')) as { f: number; man: number; to: number; after: number[] }[])
  .map(e => ({ f: e.f, man: e.man, kind: e.to ? 'in' : 'out', x: e.after[0], y: e.after[1] }));

/** Новая партия → вход в 25 → направления из записи → рамка march → «в хижину 462» → кадры до выхода; события хижины по кадрам. */
async function run(onFrame?: (f: number, app: AppSession, sel: readonly number[]) => void): Promise<{ app: AppSession; ev: Ev[]; sel: number[] }> {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
  click(app, center(app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect));
  app.input({ kind: 'key', code: KEY_ENTER, qualifier: 0 }); app.tick(0); // Ok заставки — вход в 25
  await app.settled(); app.tick(0);
  const dirs = (JSON.parse(readFileSync(join(OUT, 'hut-wait-dirs.json'), 'utf8')) as { dirs: Record<string, number> }).dirs;
  for (const m of allMen(prov(app))) if (dirs[m.index] !== undefined) m.dir = dirs[m.index];
  drag(app, MARCH[0], MARCH[1]);
  const sel = [...app.shell.prov!.selectedMen];
  // приказ — командой (вид порта после входа прокручен не так, как у эталона: meta.json view (5872, 1978)); исполняется в первом
  // кадре — как у эталона в 2004 (у всех 41 mode 1)
  app.game!.runner.send({ type: 'manToBuilding', tribe: 0, province: HOME, men: sel, building: HUT });
  const ev: Ev[] = [];
  const was = new Map(allMen(prov(app)).map(m => [m.index, m.building]));
  for (let f = F_ORDER; f < F_EXIT; f++) {
    app.tick(FRAME);
    for (const m of allMen(prov(app))) {
      const b = was.get(m.index) ?? 0;
      if (b === m.building) continue;
      if (m.building === HUT || b === HUT) ev.push({ f, man: m.index, kind: m.building === HUT ? 'in' : 'out', x: m.x, y: m.y });
      was.set(m.index, m.building);
    }
    onFrame?.(f, app, sel);
  }
  return { app, ev, sel };
}

describe('этап 50 (К), п. 10: солдат, вошедший в чужую хижину, выходит сам — c/hut-wait по кадрам ✅', () => {
  it('правый щелчок по хижине 462 рамкой march: 27 входов и 27 выходов в реальном режиме — те же люди, кадры и клетки, что у эталона; при выходе из провинции входит 778 (ChangeToEmuMode)', async () => {
    const tr = existsSync(join(workDir(), '39-province-enter/c/hut-wait/trace.jsonl'))
      ? readFileSync(join(workDir(), '39-province-enter/c/hut-wait/trace.jsonl'), 'utf8').trim().split('\n') : null;
    const rows = new Map<number, Record<string, { x: number; y: number; mode: number; status: number; doing: number; building: number }>>();
    if (tr) for (const l of tr) { const d = JSON.parse(l) as { f: number; men: Record<string, never> }; if (d.f >= F_ORDER && d.f < F_EXIT) rows.set(d.f, d.men); }
    const frameDiff: string[] = [];
    const { app, ev, sel } = await run(tr ? (f, a, sel) => { // ✅ трасса: каждый кадр у 41 посланного — клетка, mode, status, doing, постройка
      const o = rows.get(f);
      if (!o) return;
      for (const m of allMen(prov(a))) {
        if (!sel.includes(m.index)) continue;
        const r = o[m.index], lv = m.combat!.rt;
        const mine = [m.x, m.y, lv.mode, lv.status, m.doing, m.building], theirs = [r.x, r.y, r.mode, r.status, r.doing, r.building];
        if (mine.join() !== theirs.join()) frameDiff.push(`${f} ${m.index}: ${mine} ≠ ${theirs}`);
      }
    } : undefined);
    expect(sel.length).toBe(41); // число: рамка march — 41
    const o = oracleEvents();
    const real = o.filter(e => e.f < F_EXIT);
    log(`С-hut-wait (п. 10): порт — входов ${ev.filter(e => e.kind === 'in').length}, выходов ${ev.filter(e => e.kind === 'out').length}; эталон — ${real.filter(e => e.kind === 'in').length} и ${real.filter(e => e.kind === 'out').length} (+ ${o.length - real.length} при выходе); покадрово расхождений ${frameDiff.length}: ${frameDiff.slice(0, 4).join('; ')}`);
    expect([real.filter(e => e.kind === 'in').length, real.filter(e => e.kind === 'out').length]).toEqual([27, 27]); // число: ✅ выжимка
    const order = (a: Ev, b: Ev) => a.f - b.f || a.man - b.man || a.kind.localeCompare(b.kind); // в одном кадре — порядок обхода не сверяем
    expect([...ev].sort(order)).toEqual([...real].sort(order));
    // ✅ покадрово (2004…3369, 41 посланный): совпадает всё, кроме двух отталкиваний FUN_0809c070 — 1622 (3237) и 1621 (3342):
    // приказ «идти» и клетка — те же, но шаг на 3 и 1 кадр позже — поворот 45°/кадр от направления стоящего, а его меняет
    // переминание FUN_0809c340 (ГСЧ RandomServer; ГСЧ порта к этому кадру другой — до приказа иное число вызовов). Входов и
    // выходов это не задевает
    if (tr) expect([...new Set(frameDiff.map(d => parseInt(d.split(' ')[1], 10)))].sort((a, b) => a - b)).toEqual([1621, 1622]); // число: отталкиваемые
    // выход (Escape): ChangeToEmuMode — 778, шедший в хижину, входит (vslot35 вне реального режима, места есть) ✅ 3370
    app.input({ kind: 'key', code: KEY_ESC, qualifier: 0 }); app.tick(0); await app.settled(); app.tick(0);
    const inside = allMen(prov(app)).filter(m => m.building === HUT).map(m => m.index).sort((a, b) => a - b);
    const last = o.filter(e => e.f >= F_EXIT).map(e => e.man);
    expect(last).toEqual([778]); // число: ✅ выжимка — вошедший при выходе
    expect(inside).toContain(778); // число: он
    const exit = join(workDir(), '39-province-enter/c/hut-wait/exit.tsg');
    if (existsSync(exit)) { // ✅ exit.tsg: в хижине те же люди
      const s = readSave(new Uint8Array(readFileSync(exit)));
      const theirs = allMen(s.game.realm.provinces.items[HOME]).filter(m => m.building === HUT).map(m => m.index).sort((a, b) => a - b);
      expect(inside).toEqual(theirs);
      expect(showBld(bldDiffs(app.game!.state.save, s))).toBe(''); /* все поля построек — этап 95 */
    }
  }, 900_000);
});
