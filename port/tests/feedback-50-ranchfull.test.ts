// Этап 50, реализатор К, п. 11 (stages/50-province-enter-2/out/feedback-11.md, «Запись ranchfull3»): полная постройка, к ней
// шагает ещё один — отказ в кадре (TryStep → cProvince::vslot35 → cBuilding::vslot7 = 0 → Man_GoToWork). Запись эталона
// ranchfull3: новая партия → 25 → «+» раба ×4 на ранчо 480 (4 места) → 41 воин «в постройку 480». Выжимка —
// out/ranchfull3-events.json (входы/выходы, отказы, наибольшее «внутри»), направления воинов перед приказом — out/ranchfull3-dirs.json
// (как С-hut-wait: ГСЧ переминания до приказа у порта другой). Сверяется ПРАВИЛО: (а) внутри никогда больше 4; (б) кто шагнул в
// след полной постройки — в этом же кадре mode 6 status 13, цель и путь сняты, клетка та же, и дальше стоит (воин).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import { menOf, type Man, type Province } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import type { TextButton } from '../src/view/index.ts';

const files = diskFiles();
const FRAME = 83_334; // число: кадр провинции, мкс
const HOME = 25, RANCH = 480, ROOM = 4, SLAVE = 25; // число: Halls of Freedom, ранчо записи, мест (Ranch), каста раба
const KEY_ENTER = 0x48; // число: eKeyCode Return
const F_PLUS = [259, 277, 299, 319]; // число: кадры трассы, где «+» исполнен (у раба место работы 480 — ✅ трасса 794, 834, 835, 837)
const F_ORDER = 1503, F_END = 3779; // число: кадр трассы, где у 41 воина mode 1 цель 480; последний кадр до Escape
const WARRIORS = new Set([1, 6, 10, 26, 31, 34]); // число: касты воинов рамки (копейщик, лучник, Comm1, мечник, …)
const OUT = join(__dirname, '../../stages/50-province-enter-2/out');
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const prov = (app: AppSession): Province => app.game!.state.save.game.realm.provinces.items[HOME];
const allMen = (p: Province): Man[] => p.men.flatMap(l => (l ? menOf(l) : []));
const log = (s: string) => process.stderr.write(`\n${s}\n`);

type Ref = { f: number; man: number; x: number; y: number };
describe('этап 50 (К), п. 11: полное ранчо (4 из 4) — шагнувший в след получает отказ в кадре ✅ ranchfull3', () => {
  it('«+» раба ×4, 41 воин в ранчо: внутри не больше 4; отказ — mode 6 status 13 на той же клетке, цель и путь сняты, стоит; отказы — у входа, как у эталона (3)', async () => {
    const o = JSON.parse(readFileSync(join(OUT, 'ranchfull3-events.json'), 'utf8')) as { maxInside: number; refusals: Ref[]; events: { f: number; fPrev: number; man: number; kind: string; x: number; y: number }[] };
    const ev: { f: number; man: number; kind: string; x: number; y: number }[] = [];
    const { dirs, sel } = JSON.parse(readFileSync(join(OUT, 'ranchfull3-dirs.json'), 'utf8')) as { dirs: Record<string, number>; sel: number[] };
    const app = await AppSession.open(files, PLAY_MODULES, REGISTRY);
    const btn = center(app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect);
    app.input({ kind: 'move', ...btn }); app.tick(0);
    app.input({ kind: 'down', ...btn, button: 0 }); app.tick(0); app.input({ kind: 'up', ...btn, button: 0 }); app.tick(0);
    app.input({ kind: 'key', code: KEY_ENTER, qualifier: 0 }); app.tick(0);
    await app.settled(); app.tick(0);
    const frames = () => (app.game!.state.screen as { frames: number }).frames;
    const ranch = prov(app).buildings.find(b => b.index === RANCH)!;
    const to = (f: number) => { while (frames() < f - 1) app.tick(FRAME); }; // команда исполнится в кадре f
    for (const [k, f] of F_PLUS.entries()) { to(f); app.game!.runner.send({ type: 'assignWorkers', tribe: 0, province: HOME, building: RANCH, caste: SLAVE, count: k + 1 }); app.tick(FRAME); } // «+»: назначено k + 1
    const slaves = allMen(prov(app)).filter(m => m.workBuilding === RANCH).map(m => m.index).sort((a, b) => a - b);
    to(F_ORDER);
    for (const m of allMen(prov(app))) if (dirs[m.index] !== undefined) m.dir = dirs[m.index];
    expect(allMen(prov(app)).filter(m => sel.includes(m.index)).every(m => WARRIORS.has(m.caste) && m.building === 0)).toBe(true);
    app.game!.runner.send({ type: 'manToBuilding', tribe: 0, province: HOME, men: sel, building: RANCH });
    let maxIn = 0, full = 0;
    const refusals: Ref[] = [], bad: string[] = [];
    const after = new Map<number, Ref>();
    const men = () => allMen(prov(app)).filter(m => sel.includes(m.index));
    while (frames() < F_END) {
      const before = new Map(men().map(m => [m.index, { b: m.building, x: m.x, y: m.y, mode: m.combat!.rt.mode, dest: m.combat!.mv.destBuilding }]));
      const inside0 = ranch.menInside;
      const beforeAll = new Map(allMen(prov(app)).map(m => [m.index, m.building]));
      app.tick(FRAME);
      maxIn = Math.max(maxIn, ranch.menInside);
      if (ranch.menInside === ROOM) full++;
      for (const m of allMen(prov(app))) {
        const was = beforeAll.get(m.index) ?? 0;
        if (was !== m.building && (was === RANCH || m.building === RANCH)) ev.push({ f: frames(), man: m.index, kind: m.building === RANCH ? 'in' : 'out', x: m.x, y: m.y });
      }
      for (const m of men()) {
        const p = before.get(m.index)!, lv = m.combat!;
        if (p.b !== 0 || p.mode !== 1 || p.dest !== RANCH || m.building !== 0 || lv.rt.mode !== 6) continue; // число: mode 1 → 6
        const r = { f: frames(), man: m.index, x: m.x, y: m.y };
        if (inside0 !== ROOM) continue; // простой по другой причине (дошёл, путь кончился) — не отказ по местам
        refusals.push(r);
        if (lv.rt.status !== 13 || lv.mv.destBuilding !== 0 || lv.mv.route || m.x !== p.x || m.y !== p.y || m.doing !== 0) bad.push(`${r.man}@${r.f}`); // число: status 0xd
        after.set(m.index, r);
      }
      for (const [i, r] of after) { const m = men().find(x => x.index === i)!; if (m.combat!.rt.mode === 1 || m.building) bad.push(`${i} снова пошёл (${r.f})`); } // число: mode 1
    }
    log(`С-ranchfull3 (п. 11): рабы ${slaves}; внутри max ${maxIn} (эталон ${o.maxInside}), кадров «4 из 4» ${full}; отказы порт ${refusals.map(r => `${r.man}@${r.f}(${r.x},${r.y})`).join(' ')} — эталон ${o.refusals.map(r => `${r.man}@${r.f}(${r.x},${r.y})`).join(' ')}`);
    expect(sel.length).toBe(41); // число: воинов, как у эталона
    expect(slaves).toEqual([794, 834, 835, 837]); // число: ✅ те же рабы
    expect(maxIn).toBe(ROOM); // (а) ✅ не больше room — и полна бывает
    expect(bad).toEqual([]); // (б) отказ — Man_GoToWork в том же кадре, клетка та же; воин дальше стоит
    const order = (a: { f: number; man: number; kind: string }, b: { f: number; man: number; kind: string }) => a.f - b.f || a.man - b.man || a.kind.localeCompare(b.kind);
    // в трассе эталона пропущено ~100 кадров (строка не записана): событие из строки f было в кадре (fPrev, f] — берём кадр порта,
    // если он в этом окне (так у 1612: выход 1913, строки 1913 нет)
    const oev = o.events.filter(e => e.f >= F_ORDER && e.f <= F_END)
      .map(e => { const p = ev.find(x => x.man === e.man && x.kind === e.kind && x.f > e.fPrev && x.f <= e.f); return { f: p ? p.f : e.f, man: e.man, kind: e.kind, x: e.x, y: e.y }; });
    log(`  входов/выходов 480 с приказа: порт ${ev.length}, эталон ${oev.length}`);
    expect([...ev].sort(order)).toEqual([...oev].sort(order)); // ✅ входы и выходы ранчо — как у эталона
    for (const r of [...refusals, ...o.refusals]) expect(r.x >= 160 && r.x <= 168 && r.y >= 165 && r.y <= 178).toBe(true); // число: клетки у входа ранчо
  }, 900_000);
});
