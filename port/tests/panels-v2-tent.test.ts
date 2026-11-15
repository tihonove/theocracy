// Этап 16, кусок В2 — досъёмка куска А (критерий 3): вторая страница панели людей cVOBldMen (больше 9 каст), кнопки next и
// tkhg при людях внутри. Кадры — набор v2-tent (stages/16-panels-rest/src/v2_frames.py): палатка Caravan Camp №629 в
// провинции 22 (after-enter.tsg этапа 10), консолью 11 человек разных каст вошли в неё; inside.json — кто внутри (память игры).
// Палатку в сохранение не записать (при выходе в Realm её нет) — порт ставит в палатку людей тех же каст (правка ниже):
// cVOBldMen показывает только касты и их число (FUN_080f6200, порядок — BLD_MEN_ORDER), не номера людей.
// Сверка — боковая панель (640, 30, 160×546) целиком: страница 0 (next, 0xda), 9 (вторая) и снова 0 (next по кругу).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import type { GameState, Man } from '../src/core/index.ts';
import { workDir } from './lib/data.ts';
import { diffArea, dump, SIDE_AREA, sideFrame } from './lib/panel-frames.ts';
import { panelCtx } from './lib/panel-frames.ts';
import { defaultParams, loadGame } from '../src/core/index.ts';
import { economyPanelValues } from '../src/app/economy-panels.ts';
import { magicPanelValues } from '../src/app/magic-values.ts';
import { bldMenEntries, bldMenNextPage, type PanelCtx, type PanelUi } from '../src/view/panels/index.ts';

const DIR = join(workDir(), '16-panels-rest/frames/v2-tent');
const SAVE = join(DIR, 'in.tsg');
const TENT = 629, PROV = 22; // число: Building.index палатки и провинция (v2_frames.py)
const png = (f: string) => { const b = readFileSync(f); return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };
const inside = (): { building: number; men: [number, number, number][] } => JSON.parse(readFileSync(join(DIR, 'inside.json'), 'utf8'));

/** В палатку — по человеку на каждую касту из inside.json: копии своего человека провинции 22 (номер — после последнего,
 *  каста — из inside.json), одиночками племени 0; список постройки (+0x94) — они. */
const fillTent = (s: GameState) => {
  const p = s.save.game.realm.provinces.items[PROV]!, b = p.buildings.find(x => x.index === TENT)!;
  const all: Man[] = p.men.flatMap(l => [...l.singles, ...l.groups.flatMap(g => [g.leader, ...g.members])]);
  const proto = all.find(m => m.tribe === 0)!;
  let next = Math.max(...all.map(m => m.index)) + 1;
  b.workers = inside().men.map(([, caste]) => {
    const m: Man = { ...structuredClone(proto), index: next++, caste, building: TENT };
    p.men[0]!.singles.push(m);
    return m.index;
  });
};
const load = (f: string): GameState => { const b = readFileSync(f); return loadGame(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };
/** Контекст панели (как tests/panels-special-frames.test.ts): числа экономики и магии — настоящие. */
async function tentCtx(ui: Partial<PanelUi>): Promise<PanelCtx> {
  const state = load(SAVE);
  fillTent(state);
  const c0 = await panelCtx(state, { selectedBuilding: TENT, ...ui });
  const P = c0.params ?? defaultParams();
  return { ...c0, province: PROV, values: { ...economyPanelValues(P), ...magicPanelValues(P) } };
}

const CASES: { frame: string; page: number }[] = [
  { frame: 'tent-castes-p0', page: 0 }, { frame: 'tent-castes-p9', page: 9 }, { frame: 'tent-castes-wrap', page: 0 }, // число: страницы +0x3b8
];
const ready = existsSync(join(DIR, 'inside.json')) && existsSync(SAVE);

describe('cVOBldMen: 11 каст в палатке — две страницы (досъёмка куска А)', () => {
  it.runIf(ready)('11 каст: next листает 0 → 9 → 0 (FUN_080f5ef0, Notify 0xda)', async () => {
    const c = await tentCtx({});
    const b = c.state.save.game.realm.provinces.items[PROV]!.buildings.find(x => x.index === TENT)!;
    const e = bldMenEntries(c, b);
    expect(e.length).toBe(11); // число: касты inside.json
    expect(bldMenNextPage(e, 0)).toBe(9);
    expect(bldMenNextPage(e, 9)).toBe(0);
  });
  for (const k of CASES) {
    const ref = join(DIR, `${k.frame}.png`);
    it.runIf(ready && existsSync(ref))(`${k.frame}: панель — 100 %`, async () => {
      const c = await tentCtx({ bldMenPage: k.page });
      const f = await sideFrame(c, { open: true, child: 'bld' });
      dump(`v2-${k.frame}`, f);
      const d = diffArea(f, png(ref), SIDE_AREA, []);
      console.log(`${k.frame}: ${d.matched}/${d.total}, остаток ${d.residual} ${JSON.stringify(d.box)}`);
      expect(d.residual).toBe(0);
    });
  }
});

describe('манифест кадров куска В2 (out/manifest-frames-v2.sha256)', () => {
  it('каждый файл под манифестом совпадает по sha256; кадры и входы тестов В2 — под ним', async () => {
    const { createHash } = await import('node:crypto');
    const { repoRoot } = await import('../src/platform/node/gamedir.ts');
    const rows = readFileSync(join(repoRoot, 'stages/16-panels-rest/out/manifest-frames-v2.sha256'), 'utf8').trim().split('\n').map(l => l.split(/\s+/));
    const listed = new Map(rows.map(([h, p]) => [p!, h!]));
    for (const [p, h] of listed) {
      const f = join(workDir(), p);
      if (existsSync(f)) expect(createHash('sha256').update(readFileSync(f)).digest('hex'), p).toBe(h);
    }
    for (const f of ['v2-tent/in.tsg', 'v2-tent/inside.json', ...CASES.map(k => `v2-tent/${k.frame}.png`), 'v2-modal/in.tsg', 'v2-modal/run.json', 'v2-modal/p-set.png'])
      expect(listed.has(`16-panels-rest/frames/${f}`), f).toBe(true);
  });
});
