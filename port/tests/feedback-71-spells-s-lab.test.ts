// Этап 71, критерий 3, пачка S: вид заклинаний с одним спрайтом в лаборатории (вид magic) на состояниях
// states/built/feedback-71.ts (magic-s-*: жрец/вампир игрока у врагов). Приказ — адресом лаборатории (`cmd=1@cast:…`), как
// ссылки stages/71-feedback-15/out/how-to-run.md. Проверки по ходу каста: точки и кадры спрайтов класса — как vslot9 оригинала
// (magic-view.ts, юнит — feedback-71-spells-s.test.ts); снимок кадров вида — регрессия.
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
import { spellSprites, ufoSprites } from '../src/app/magic-view.ts';
import { PHASE, type ActiveSpell } from '../src/magic/index.ts';
import type { MissileSprite } from '../src/view/province/index.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB71_SPELLS_S_STATES } from '../states/built/feedback-71.ts';

const PROV = 25; // число: провинция 25
const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs(), []);
const REAL = `modules=combat=original,magic=original&cmd=enterProvince:province=${PROV}`;
const FOE_AT = { x: 126, y: 241 }; // число: клетка врага (MAGIC_AT.foes[0])
type Aim = 'man' | 'point' | 'none';
/** Состояние → номер заклинания и цель приказа. */
const CASE: Record<string, { no: number; aim: Aim }> = {
  'magic-s-sun1': { no: 1, aim: 'man' }, 'magic-s-sun2': { no: 2, aim: 'none' }, 'magic-s-sun3': { no: 3, aim: 'point' }, // число: номера классов
  'magic-s-sun6': { no: 6, aim: 'point' }, 'magic-s-moon1': { no: 7, aim: 'man' }, 'magic-s-moon6': { no: 12, aim: 'none' }, // число: номера классов
  'magic-s-stars3': { no: 15, aim: 'point' }, 'magic-s-stars5': { no: 17, aim: 'point' }, 'magic-s-stars6': { no: 18, aim: 'none' }, // число: номера классов
  'magic-s-nature1': { no: 19, aim: 'point' }, 'magic-s-vampire1': { no: 31, aim: 'man' }, 'magic-s-vampire2': { no: 32, aim: 'man' }, // число: номера классов
};
const FILE: Record<number, string[]> = {
  1: ['sun1.sp0'], 2: ['sun2.sp0'], 3: ['sun3.sp0'], 6: ['sun6.sp0'], 7: ['moon1.sp0'], 12: ['moon6.sp0'], 15: ['stars3b.sp0', 'stars3s.sp0'], // число: номера классов
  17: ['stars5.sp0'], 18: ['stars6.sp0'], 19: ['nature1.sp0'], 31: ['veres.spn'], 32: ['veres.spn'], // число: номера классов
};
const men = (s: GameState): Man[] => s.save.game.realm.provinces.items[PROV]!.men.flatMap(l => (l ? menOf(l) : []));
const spellsOf = (s: GameState, no: number): ActiveSpell[] => (s.save.game.realm.provinces.items[PROV]!.magic?.spells ?? []).filter(x => x.no === no);
const sha = (px: Uint16Array) => createHash('sha256').update(px).digest('hex');

/** Адрес лаборатории: состояние, приказ своему заклинателю (жрецу/вампиру) по первому врагу / в его клетку / без цели. */
async function address(id: string, t: number): Promise<string> {
  const s0 = await openSession(cat, src, parseAddress(`view=magic&state=built/${id}&${REAL}&t=0`));
  const all = men(s0.state), me = all.find(m => m.tribe === 0 && m.x === 118 && m.y === 240)!, foe = all.find(m => m.tribe === 1 && m.x === FOE_AT.x && m.y === FOE_AT.y)!; // число: клетка заклинателя
  const c = CASE[id]!, aim = c.aim === 'man' ? `,target=${foe.index}` : c.aim === 'point' ? `,x=${FOE_AT.x},y=${FOE_AT.y}` : '';
  return `view=magic&state=built/${id}&${REAL}&cmd=1@cast:tribe=0,province=${PROV},caster=${me.index},spell=${c.no}${aim}&t=${t}`;
}
const ofClass = (list: MissileSprite[], no: number) => list.filter(m => FILE[no]!.some(f => m.file.endsWith(f)));

describe('состояния пачки S', () => {
  it('в каталоге, все 12 — с описанием и приказом', () => {
    expect(FB71_SPELLS_S_STATES.map(b => b.id).sort()).toEqual(Object.keys(CASE).sort());
    for (const b of FB71_SPELLS_S_STATES) expect(BUILT_STATES).toContain(b);
  });

  it.each(Object.keys(CASE))('%s: приказ адресом — заклинание идёт, спрайты по vslot9 оригинала', async id => {
    const { no } = CASE[id]!;
    const s = await openSession(cat, src, parseAddress(await address(id, 1)));
    let seenObj = 0, drawn = 0;
    const phases = new Set<number>();
    for (let t = 1; t < 260; t++) { // число: тактов — каст ≈ 70 и действие
      s.step();
      const p = s.state.save.game.realm.provinces.items[PROV]!;
      const sps = spellsOf(s.state, no).filter(x => x.phase !== PHASE.wait);
      if (!sps.length) continue;
      seenObj++;
      const list = ofClass(ufoSprites(p), no);
      for (const sp of sps) phases.add(sp.phase);
      drawn += list.length;
      expect(list.length).toBe(sps.reduce((a, sp) => a + spellSprites(sp).length, 0)); // ufoList — объекты класса по своим обработчикам
      for (const sp of sps) {
        const list = spellSprites(sp);
        if (no === 6) for (const m of list) expect([m.x, m.y]).toEqual([sp.targetX, sp.targetY + 15]); // число: Sun6 — в цели + 15
        if (no === 17) for (const m of list) expect([m.x, m.y]).toEqual([sp.targetX, sp.targetY]); // число: Stars5 — в цели
        if (no === 7) for (const m of list) expect([m.x, m.y, m.cellAt]).toEqual([sp.posX, sp.posY - 15, { x: sp.targetX, y: sp.targetY - 15 }]); // число: Moon1
        if (no === 19 && list.length) expect([list[0]!.x, list[0]!.y]).toEqual([sp.data.ex, sp.data.ey]); // число: Nature1 — глаз
        if ((no === 31 || no === 32) && sp.phase !== PHASE.act2) expect(list).toEqual([]); // число: Vampire — только фаза 3
        if (no === 3 && sp.phase !== PHASE.act) expect(list).toEqual([]); // число: Sun3 — только фаза 2
      }
    }
    expect(seenObj, 'объект заклинания жил').toBeGreaterThan(0);
    if (no === 12 || no === 18) expect(drawn).toBe(0); // число: Moon6, Stars6 — vslot9 пуст
    else expect(drawn).toBeGreaterThan(0);
    if (no === 2) expect([...phases].sort()).toEqual(expect.arrayContaining([PHASE.act, PHASE.act2])); // число: Sun2 — вход и цикл (выход — юнит: в бою жрец обрывает каст раньше)
  }, 180_000);

  it('Nature1: глаз летит — точка спрайта меняется', async () => {
    const s = await openSession(cat, src, parseAddress(await address('magic-s-nature1', 1)));
    const pts = new Set<string>();
    for (let t = 1; t < 200; t++) { // число: тактов
      s.step();
      for (const m of ofClass(ufoSprites(s.state.save.game.realm.provinces.items[PROV]!), 19)) pts.add(`${m.x},${m.y}`); // число: Nature1
    }
    expect(pts.size).toBeGreaterThan(20); // число: точек полёта
  }, 120_000);
});

describe('снимки (регрессия): кадры вида magic с заклинаниями пачки S', () => {
  it('по три кадра на состояние: первый такт со спрайтом класса (или с объектом — Moon6/Stars6), +6, +20', async () => {
    const frames: Record<string, string> = {};
    for (const id of Object.keys(CASE)) {
      const { no } = CASE[id]!;
      const s = await openSession(cat, src, parseAddress(await address(id, 1)));
      let t0 = -1;
      for (let t = 1; t < 260; t++) { // число: тактов
        s.step();
        const p = s.state.save.game.realm.provinces.items[PROV]!;
        const live = spellsOf(s.state, no).some(x => x.phase !== PHASE.wait);
        if (t0 < 0 && live && (no === 12 || no === 18 || ofClass(ufoSprites(p), no).length)) t0 = t; // число: Moon6, Stars6
        if (t0 >= 0 && [t0, t0 + 6, t0 + 20].includes(t)) frames[`${id}@+${t - t0}`] = sha((await magicLabFrame(s, PROV, magicSelection(s.state, PROV), new Map())).px); // число: смещения тактов
        if (t0 >= 0 && t > t0 + 20) break; // число: последний снимок
      }
      expect(t0, id).toBeGreaterThan(0);
    }
    await expect(JSON.stringify(frames, null, 1)).toMatchFileSnapshot('./__snapshots__/feedback-71-spells-s/frames.json');
  }, 600_000);
});
