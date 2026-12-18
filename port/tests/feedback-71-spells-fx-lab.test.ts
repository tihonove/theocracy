// Этап 71, критерий 3, пачка «частицы и большие»: Sun5, Moon3, Stars2, Nature6, Nature3, Soul1, Soul3 в лаборатории (вид magic)
// на состояниях states/built/feedback-71.ts (magic-fx-*: жрец игрока у врагов). Приказ — адресом лаборатории (`cmd=1@cast:…`),
// как ссылки stages/71-feedback-15/out/how-to-run.md. Проверки по ходу каста: спрайты класса — по vslot9 оригинала (точки — из
// полей объекта; юнит — feedback-71-spells-fx.test.ts), их много (частицы), а не один у жреца; снимок кадров вида — регрессия.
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
import { FB71_SPELLS_FX_STATES } from '../states/built/feedback-71.ts';
import { selapParams } from './lib/economy-oracle.ts';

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
/** Состояние → номер заклинания, цель приказа, файлы спрайтов класса и наибольшее число спрайтов за такт не меньше `many`. */
const CASE: Record<string, { no: number; aim: Aim; files: string[]; many: number }> = {
  'magic-fx-sun5': { no: 5, aim: 'point', files: ['sun5.sp0'], many: 10 }, // число: Sun5, вспышек ≥ 10
  'magic-fx-moon3': { no: 9, aim: 'point', files: ['moon3.sp0'], many: 10 }, // число: Moon3, клубов ≥ 10
  'magic-fx-stars2': { no: 14, aim: 'none', files: ['stars2.sp0', 'stars2po.sp0'], many: 2 }, // число: Stars2 — облако и искра
  'magic-fx-nature6': { no: 24, aim: 'none', files: ['nature6.sp0'], many: 20 }, // число: Nature6, частиц ≥ 20
  'magic-fx-nature3': { no: 21, aim: 'point', files: ['nature3g.sp0', 'nature3s.sp0'], many: 10 }, // число: Nature3, корней ≥ 10
  'magic-fx-soul1': { no: 25, aim: 'man', files: ['soul1.sp0'], many: 6 }, // число: Soul1 — 6 духов
  'magic-fx-soul3': { no: 27, aim: 'point', files: ['soul3a.sp0', 'soul3b.sp0'], many: 20 }, // число: Soul3, душ ≥ 20
};
const men = (s: GameState): Man[] => s.save.game.realm.provinces.items[PROV]!.men.flatMap(l => (l ? menOf(l) : []));
const spellsOf = (s: GameState, no: number): ActiveSpell[] => (s.save.game.realm.provinces.items[PROV]!.magic?.spells ?? []).filter(x => x.no === no);
const sha = (px: Uint16Array) => createHash('sha256').update(px).digest('hex');
const ofClass = (list: MissileSprite[], id: string) => list.filter(m => CASE[id]!.files.some(f => m.file.endsWith(`/${f}`)));

async function address(id: string, t: number): Promise<string> {
  const s0 = await openSession(cat, src, parseAddress(`view=magic&state=built/${id}&${REAL}&t=0`));
  const all = men(s0.state), me = all.find(m => m.tribe === 0 && m.x === 118 && m.y === 240)!, foe = all.find(m => m.tribe === 1 && m.x === FOE_AT.x && m.y === FOE_AT.y)!; // число: клетка жреца
  const c = CASE[id]!, aim = c.aim === 'man' ? `,target=${foe.index}` : c.aim === 'point' ? `,x=${FOE_AT.x},y=${FOE_AT.y}` : '';
  return `view=magic&state=built/${id}&${REAL}&cmd=1@cast:tribe=0,province=${PROV},caster=${me.index},spell=${c.no}${aim}&t=${t}`;
}

describe('состояния пачки «частицы и большие»', () => {
  it('в каталоге, все 7 — с описанием', () => {
    expect(FB71_SPELLS_FX_STATES.map(b => b.id).sort()).toEqual(Object.keys(CASE).sort());
    for (const b of FB71_SPELLS_FX_STATES) { expect(BUILT_STATES).toContain(b); expect(b.description.length).toBeGreaterThan(100); } // число: описание не пустое
  });

  it.each(Object.keys(CASE))('%s: приказ адресом — заклинание идёт, спрайты класса по vslot9 (много, не у жреца)', async id => {
    const { no, many } = CASE[id]!;
    const P = selapParams();
    const s = await openSession(cat, src, parseAddress(await address(id, 1)));
    let live = 0, most = 0, atCaster = 0, total = 0;
    for (let t = 1; t < 700; t++) { // число: тактов — каст ≈ 70 и действие (Soul3 ≈ 400)
      s.step();
      const p = s.state.save.game.realm.provinces.items[PROV]!;
      const sps = spellsOf(s.state, no).filter(x => x.phase !== PHASE.wait);
      if (!sps.length) { if (live) break; continue; }
      live++;
      const list = ofClass(ufoSprites(p, undefined, undefined, P), id);
      expect(list.length).toBe(sps.reduce((a, sp) => a + spellSprites(sp, undefined, P).length, 0));
      most = Math.max(most, list.length); total += list.length;
      for (const sp of sps) if (no !== 14) atCaster += list.filter(m => m.x === sp.startX && m.y === sp.startY).length; // число: Stars2 — облако на жреце по коду
    }
    expect(live, 'объект заклинания жил').toBeGreaterThan(0);
    expect(most, 'спрайтов за такт').toBeGreaterThanOrEqual(many);
    expect(atCaster, 'не «всё у жреца»').toBeLessThan(total / 4); // число: доля в пикселе жреца
  }, 240_000);
});

describe('снимки (регрессия): кадры вида magic с заклинаниями пачки «частицы и большие»', () => {
  it('по три кадра на состояние: первый такт со спрайтом класса, +6, +20', async () => {
    const frames: Record<string, string> = {};
    const P = selapParams();
    for (const id of Object.keys(CASE)) {
      const { no } = CASE[id]!;
      const s = await openSession(cat, src, parseAddress(await address(id, 1)));
      let t0 = -1;
      for (let t = 1; t < 400; t++) { // число: тактов
        s.step();
        const p = s.state.save.game.realm.provinces.items[PROV]!;
        if (t0 < 0 && spellsOf(s.state, no).length && ofClass(ufoSprites(p, undefined, undefined, P), id).length) t0 = t;
        if (t0 >= 0 && [t0, t0 + 6, t0 + 20].includes(t)) frames[`${id}@+${t - t0}`] = sha((await magicLabFrame(s, PROV, magicSelection(s.state, PROV), new Map())).px); // число: смещения тактов
        if (t0 >= 0 && t > t0 + 20) break; // число: последний снимок
      }
      expect(t0, id).toBeGreaterThan(0);
    }
    await expect(JSON.stringify(frames, null, 1)).toMatchFileSnapshot('./__snapshots__/feedback-71-spells-fx/frames.json');
  }, 600_000);
});
