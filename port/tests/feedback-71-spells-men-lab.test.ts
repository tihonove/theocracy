// Этап 71, критерий 3, пачка «эффект на людях»: заклинания, которые рисует человек (cMan +0x1b0 → vslot13/14 заклинания), в
// лаборатории (вид magic) на состояниях states/built/feedback-71.ts (magic-men-*). Приказ — адресом лаборатории (`cmd=1@cast:…`),
// как ссылки stages/71-feedback-15/out/how-to-run.md. Проверки по ходу каста: объект класса в ufoList не рисует ничего, вид
// людей под заклинанием — у каждого из списка +0x388 (групповые) / у жреца («на себя»), кадр заклинания — в фазах класса
// (юнит — feedback-71-spells-men.test.ts); снимок кадров вида — регрессия.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { menOf, type GameState, type Man } from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { magicLabFrame, magicSelection } from '../src/app/magic-lab.ts';
import { manSpellLooks, spellSpriteName, spellSprites, ufoSprites } from '../src/app/magic-view.ts';
import { PHASE, type ActiveSpell } from '../src/magic/index.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB71_SPELLS_MEN_STATES } from '../states/built/feedback-71.ts';
import { selapParams } from './lib/economy-oracle.ts';

const PROV = 25; // число: провинция 25
const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs(), []);
const REAL = `modules=combat=original,magic=original&cmd=enterProvince:province=${PROV}`;
const LEAD = { x: 119, y: 238 }, CELL = { x: 126, y: 230 }; // число: клетка командира Comm1 (magic-group), клетка переноса Soul5
type Aim = 'man' | 'point' | 'none';
/** Состояние → номер заклинания, цель приказа и фазы, в которых рисуется кадр заклинания на человеке. */
const CASE: Record<string, { no: number; aim: Aim; fx: number[] }> = {
  'magic-men-sun4': { no: 4, aim: 'man', fx: [PHASE.act2] }, 'magic-men-moon2': { no: 8, aim: 'none', fx: [PHASE.act, PHASE.act2, PHASE.end] }, // число: номера классов
  'magic-men-moon4': { no: 10, aim: 'man', fx: [PHASE.act2] }, 'magic-men-stars4': { no: 16, aim: 'man', fx: [PHASE.act2] }, // число: номера классов
  'magic-men-nature2': { no: 20, aim: 'none', fx: [PHASE.act2] }, 'magic-men-nature5': { no: 23, aim: 'man', fx: [PHASE.act2] }, // число: номера классов
  'magic-men-soul2': { no: 26, aim: 'none', fx: [PHASE.act2] }, 'magic-men-soul4': { no: 28, aim: 'man', fx: [PHASE.act, PHASE.act2] }, // число: номера классов
  'magic-men-soul5': { no: 29, aim: 'point', fx: [] }, // число: номер класса (анимации нет — мерцание самого человека)
};
const men = (s: GameState): Man[] => s.save.game.realm.provinces.items[PROV]!.men.flatMap(l => (l ? menOf(l) : []));
const spellsOf = (s: GameState, no: number): ActiveSpell[] => (s.save.game.realm.provinces.items[PROV]!.magic?.spells ?? []).filter(x => x.no === no);
const sha = (px: Uint16Array) => createHash('sha256').update(px).digest('hex');

async function address(id: string, t: number): Promise<string> {
  const s0 = await openSession(cat, src, parseAddress(`view=magic&state=built/${id}&${REAL}&t=0`));
  const all = men(s0.state), me = all.find(m => m.tribe === 0 && m.x === 118 && m.y === 240)!, lead = all.find(m => m.tribe === 0 && m.x === LEAD.x && m.y === LEAD.y); // число: клетка заклинателя
  const c = CASE[id]!, aim = c.aim === 'man' ? `,target=${lead!.index}` : c.aim === 'point' ? `,x=${CELL.x},y=${CELL.y}` : '';
  return `view=magic&state=built/${id}&${REAL}&cmd=1@cast:tribe=0,province=${PROV},caster=${me.index},spell=${c.no}${aim}&t=${t}`;
}

describe('состояния пачки «эффект на людях»', () => {
  it('в каталоге, все 9 — с описанием', () => {
    expect(FB71_SPELLS_MEN_STATES.map(b => b.id).sort()).toEqual(Object.keys(CASE).sort());
    for (const b of FB71_SPELLS_MEN_STATES) { expect(BUILT_STATES).toContain(b); expect(b.description.length).toBeGreaterThan(100); } // число: описание не пустое
  });

  it.each(Object.keys(CASE))('%s: приказ адресом — заклинание идёт; рисует человек, а не объект', async id => {
    const { no, fx } = CASE[id]!;
    const P = selapParams();
    const s = await openSession(cat, src, parseAddress(await address(id, 1)));
    let live = 0, withFx = 0, under = 0, hidden = 0;
    for (let t = 1; t < 400; t++) { // число: тактов — каст ≈ 70 и действие
      s.step();
      const p = s.state.save.game.realm.provinces.items[PROV]!;
      const sps = spellsOf(s.state, no).filter(x => x.phase >= PHASE.act);
      if (!sps.length) continue;
      live++;
      for (const sp of sps) expect(spellSprites(sp)).toEqual([]); // vslot9 пуст
      const name = spellSpriteName(no);
      if (name) expect(ufoSprites(p).filter(m => m.file === `data/spell/${name}.sp0`)).toEqual([]); // прочие (охрана Moon1 жреца Moon) — свои
      const look = manSpellLooks(p, P)!;
      const sp = sps[0]!, who = sp.men.length ? sp.men.filter(Boolean) : [sp.caster];
      for (const m of men(s.state).filter(x => who.includes(x.index) && x.cur[0] > 0)) {
        const l = look(m);
        expect(l, `человек ${m.index} под заклинанием`).toBeDefined();
        under++;
        if (l!.fx) { withFx++; expect(fx).toContain(sp.phase); expect(l!.fx.file).toMatch(/^data\/spell\/.*\.sp0$/); }
        if (l!.man === null) hidden++;
      }
    }
    expect(live, 'объект заклинания жил').toBeGreaterThan(0);
    expect(under).toBeGreaterThan(0);
    if (no === 29) expect(hidden, 'Soul5: frame & 3 = 2 — человек не рисуется').toBeGreaterThan(0); // число: Soul5
    else expect(withFx).toBeGreaterThan(0);
  }, 240_000);

  it('групповые: кадр заклинания — на каждом человеке отряда (5: командир и 4 мечника)', async () => {
    const s = await openSession(cat, src, parseAddress(await address('magic-men-sun4', 1)));
    const P = selapParams();
    let most = 0;
    for (let t = 1; t < 120; t++) { // число: тактов
      s.step();
      const p = s.state.save.game.realm.provinces.items[PROV]!, look = manSpellLooks(p, P);
      if (look) most = Math.max(most, men(s.state).filter(m => look(m)?.fx).length);
    }
    expect(most).toBeGreaterThanOrEqual(4); // число: отряд (без убитых)
  }, 120_000);
});

describe('снимки (регрессия): кадры вида magic с эффектом на людях', () => {
  it('по три кадра на состояние: первый такт с людьми под заклинанием, +6, +20', async () => {
    const frames: Record<string, string> = {};
    const P = selapParams();
    for (const id of Object.keys(CASE)) {
      const { no } = CASE[id]!;
      const s = await openSession(cat, src, parseAddress(await address(id, 1)));
      let t0 = -1;
      for (let t = 1; t < 400; t++) { // число: тактов
        s.step();
        const p = s.state.save.game.realm.provinces.items[PROV]!;
        const on = spellsOf(s.state, no).some(x => x.phase >= PHASE.act) && manSpellLooks(p, P) !== undefined;
        if (t0 < 0 && on) t0 = t;
        if (t0 >= 0 && [t0, t0 + 6, t0 + 20].includes(t)) frames[`${id}@+${t - t0}`] = sha((await magicLabFrame(s, PROV, magicSelection(s.state, PROV), new Map())).px); // число: смещения тактов
        if (t0 >= 0 && t > t0 + 20) break; // число: последний снимок
      }
      expect(t0, id).toBeGreaterThan(0);
    }
    await expect(JSON.stringify(frames, null, 1)).toMatchFileSnapshot('./__snapshots__/feedback-71-spells-men/frames.json');
  }, 600_000);
});
