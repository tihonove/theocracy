// Панели одного человека и группы с числами бойца (этап 8, критерий 4) против кадров досъёмки В2:
// work/8-combat/panels/<кадр>.png (stages/8-combat/src/panels.py; meta.json — кто выделен и поля людей из памяти в тот же кадр).
// Состояние — старт записи (battles/B1, B5, B2 start.tsg), поля выделенных (HP, ST, ATT, DEF, XP и максимумы) — из meta.json
// (у эталона они пересчитаны после загрузки; порт берёт их как есть). Сверяется область боковой панели (640, 30, 160×546);
// панель рисуют виды этапа 14 (cVOSelectedMan / группа), числа — поля Man ядра (адаптер не нужен).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { menOf } from '../src/core/index.ts';
import { workDir } from './lib/data.ts';
import { loadSave } from './lib/province-frames.ts';
import { diffArea, dump, PROVINCE, SIDE_AREA, panelCtx, sideFrame } from './lib/panel-frames.ts';

interface MetaMan { hp: number; mhp: number; st: number; mst: number; att: number; matt: number; def: number; mdef: number; xp: number; nitems: number }
const metaPath = join(workDir(), '8-combat/panels/meta.json');
const CASES = [
  ['man-one-space', '8-combat/battles/B1/start.tsg'],
  ['man-item-space', '8-combat/battles/B5/start.tsg'],
  ['group-sword5-space', '8-combat/battles/B2/start.tsg'],
] as const;
/** Маски с причиной: ползунок блока значков каст группы cVOSlider (8, 0x1c) — ширина бегунка gomboc.raw не разобрана этапом 14
 *  (❓ stages/14-panels: «ширина бегунка … ❓ кадров нет» — теперь кадр есть: у одной касты бегунок во всю дорожку). */
const MASKS: Readonly<Record<string, { x: number; y: number; w: number; h: number }[]>> = {
  'group-sword5-space': [{ x: 640 + 8, y: 30 + 0x89 + 2 + 0x1c, w: 0x90, h: 8 }], // число: (640, 30) + (0, 0x89) + блок (0xf, 2) + ползунок (8, 0x1c); дорожка 144×8
};
/** Остаток (пикс.) — прогон 2026-11-14. */
const RESIDUAL: Readonly<Record<string, number>> = { 'man-one-space': 0, 'man-item-space': 0, 'group-sword5-space': 0 }; // число: записанные остатки

describe.skipIf(!existsSync(metaPath))('панели человека и группы против досъёмки В2', () => {
  const meta = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, 'utf8')) as Record<string, { selected: number[]; men: Record<string, MetaMan> }> : {};
  it.each(CASES)('%s', async (name, start) => {
    const m = meta[name];
    const st = loadSave(start);
    const p = st.save.game.realm.provinces.items[PROVINCE];
    const all = p.men.flatMap(l => (l ? menOf(l) : []));
    for (const i of m.selected) {
      const x = all.find(q => q.index === i)!, f = m.men[String(i)];
      expect(x, `человек ${i}`).toBeTruthy();
      x.cur = [f.hp, f.st, f.att, f.def]; x.max = [f.mhp, f.mst, f.matt, f.mdef]; x.xp = f.xp;
      expect(x.items.length).toBe(f.nitems);
    }
    const c = await panelCtx(st, { selectedMen: m.selected });
    const f = await sideFrame(c, { open: true, child: 'men' });
    dump(`panel-${name}`, f);
    const b = readFileSync(join(workDir(), `8-combat/panels/${name}.png`));
    const ref = decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
    const d = diffArea(f, ref, SIDE_AREA, MASKS[name] ?? []);
    console.log(`панель ${name}: маска ${d.masked} пикс.; совпало ${d.matched}/${d.total} (${((100 * d.matched) / d.total).toFixed(3)} %), остаток ${d.residual}, рамка ${JSON.stringify(d.box)}`);
    expect(d.residual).toBeLessThanOrEqual(RESIDUAL[name] ?? 0);
  });
});
