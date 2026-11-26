// Этап 31, кусок В (критерий 10): подсказки кнопки Ceremony _NoXP и _NoJewel (cVOBldPyramid::vslot6 0x80f0660, ceremonyHelpKey
// app/magic-values.ts) против кадров эталона stages/31-ui-tails-2/src/tails_frames.py (work/31-ui-tails-2/tails/{noxp,nojewel}):
// в том же сеансе, где лунный жрец и 6 рабов вошли в High Moon Pyramid №714 (жрец назначен — без перезагрузки), щелчок по
// пирамиде и курсор на Ceremony. NoXP — selap исходный (опыт 0 < HIGHPRIEST_MINXP); NoJewel — selap HIGHPRIEST_MINXP=0,
// EGY_DB_FOPAP_ARA=1000 (драгоценностей 450; «%d» строки — цена). Порт грузит after.tsg (сохранение того же сеанса после кадров)
// с теми же параметрами: боковая панель 100 % (маска — курсор 40×40), нижняя полоса с подсказкой 100 %.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { decodePng } from '@loaders/node/pngread.ts';
import { defaultParams, loadGame, type Params } from '../src/core/index.ts';
import { economyPanelValues } from '../src/app/economy-panels.ts';
import { magicPanelValues } from '../src/app/magic-values.ts';
import { msgBarLabFrame } from '../src/app/msgbar-lab.ts';
import { msgBarEmpty, msgBarHover, paintMsgBar } from '../src/app/msgbar.ts';
import { BLD_PANEL, type PanelCtx } from '../src/view/panels/index.ts';
import { msgBarFiles } from '../src/view/province/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { workDir } from './lib/data.ts';
import { diffArea, dump, panelCtx, SIDE_AREA, sideFrame } from './lib/panel-frames.ts';

const DIR = join(workDir(), '31-ui-tails-2/tails');
const MOON = 714; // число: High Moon Pyramid в 9-magic/mana/start.tsg
const CEREMONY = { x: 708, y: 473 }; // число: (640 + 0x12, 30 + 0x1b1) + середина кнопки
const CURSOR = { ...CEREMONY, w: 40, h: 40 }; // число: маска курсора 40×40 от точки
const BAR = { x: 0, y: 0x240, w: 800, h: 24 }; // число: cVOProvMsgBar (0, 0x240), fopanel3.raw 800×24
const CASES: Record<string, { key: string; frames: string[] }> = {
  noxp: { key: 'HTLE_GT_Bld_CeremonyB_NoXP', frames: ['hint', 'hint2'] },
  nojewel: { key: 'HTLE_GT_Bld_CeremonyB_NoJewel', frames: ['hint', 'hint2'] },
};
const png = (f: string) => { const b = readFileSync(f); return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };

describe('подсказки Ceremony NoXP / NoJewel против кадров эталона (tails_frames.py)', () => {
  for (const [set, k] of Object.entries(CASES)) {
    const run = join(DIR, set, 'run.json'), save = join(DIR, set, 'after.tsg');
    it.skipIf(!existsSync(run) || !existsSync(save))(`${set}: ключ ${k.key}, панель и полоса 100 %`, async () => {
      const meta = JSON.parse(readFileSync(run, 'utf8')) as { selap: Partial<Params> | null };
      const b = readFileSync(save);
      const state = loadGame(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
      const p = state.save.game.realm.provinces.items[25]!, pyr = p.buildings.find(x => x.index === MOON)!; // число: провинция 25
      expect(pyr.workers.length, 'внутри: 6 рабов и жрец').toBe(7); // число: man slave 0 6 + man moonpriest 0 1
      const c0 = await panelCtx(state, { selectedBuilding: MOON });
      const P = { ...(c0.params ?? defaultParams()), ...(meta.selap ?? {}) } as Params;
      const c: PanelCtx = { ...c0, params: P, values: { ...economyPanelValues(P), ...magicPanelValues(P) } };
      expect(c.values['bld.pyramid.ceremonyHelp']!(c)).toBe(k.key);
      const btn = BLD_PANEL.elements(c).find(e => e.kind === 'button' && e.id === 'bld-ceremony');
      const text = btn && btn.kind === 'button' ? btn.help?.(c) ?? null : null;
      expect(text).toBeTruthy();
      // панель (кадр «pyr» — без курсора на кнопке, «hint» — курсор на Ceremony)
      const side = await sideFrame(c, { open: true, child: 'bld' });
      // полоса: подсказка под курсором (FUN_080bb590, сообщений нет — видна всё время)
      const bar = await msgBarLabFrame(diskFiles(), state, {}, msgBarEmpty());
      await c.res.load(msgBarFiles());
      paintMsgBar(bar, c.res, msgBarHover(msgBarEmpty(), { id: 'bld-ceremony', text: text! }, true));
      const out: string[] = [];
      for (const fr of ['pyr', ...k.frames]) {
        const ref = png(join(DIR, set, `${fr}.png`));
        const d = diffArea(side, ref, SIDE_AREA, fr === 'pyr' ? [] : [CURSOR]);
        out.push(`${set}/${fr}: панель ${d.matched}/${d.total} (маска ${d.masked})`);
        expect(d.residual, `${set}/${fr}: панель ${JSON.stringify(d.box)}`).toBe(0);
        if (fr === 'pyr') continue;
        const db = diffArea(bar, ref, BAR);
        out.push(`${set}/${fr}: полоса «${text}» ${db.matched}/${db.total}`);
        expect(db.residual, `${set}/${fr}: полоса ${JSON.stringify(db.box)}`).toBe(0);
      }
      dump(`ceremony-${set}-side`, side); dump(`ceremony-${set}-bar`, bar);
      console.log(out.join('\n'));
    });
  }
});

// Манифест stages/31-ui-tails-2/out/manifest-tails.sha256: кадры и сохранения под ним, sha256 совпадают.
describe('manifest-tails.sha256 этапа 31', () => {
  const man = fileURLToPath(new URL('../../stages/31-ui-tails-2/out/manifest-tails.sha256', import.meta.url));
  const rows = existsSync(man) ? readFileSync(man, 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split(/\s+/) as [string, string]) : [];
  it('кадры наборов noxp, nojewel, governor2 — под манифестом', () => {
    for (const [set, fr] of [['noxp', 'hint'], ['noxp', 'after.tsg'], ['nojewel', 'hint'], ['nojewel', 'after.tsg'], ['governor2', 'gov2-0'], ['governor2', 'run.json']])
      expect(rows.some(([, p]) => p === `31-ui-tails-2/tails/${set}/${fr.includes('.') ? fr : `${fr}.png`}`), `${set}/${fr}`).toBe(true);
  });
  it.skipIf(!existsSync(DIR))('sha256 совпадают', () => {
    for (const [h, p] of rows) expect(createHash('sha256').update(readFileSync(join(workDir(), p))).digest('hex'), p).toBe(h);
  });
});
