// Этап 40, кусок В (критерии 12, 13): блок значков каст группы — значение ползунка при входе и правило «ползунок только при
// каст > 3» против кадров эталона этапа 40 (s6-year: e40-s6 — рамка как у e38-s6load, кадр s4; e40-gone — первый вход, Alt+s —
// все рабы, кадр f1). Кто выделен у эталона — из памяти (s6-band-selected.json, m_sel.py). Разбор — out/part-c-scroll.md.
import { describe, expect, it } from 'vitest';
import { menSliderStep, panelsIdle } from '../src/app/panels/input.ts';
import { MEN_ENTRY_VALUE } from '../src/app/panels/men-slider.ts';
import { keySelect } from '../src/app/keysel.ts';
import { diffArea, dump, panelCtx, PROVINCE, SIDE_AREA, sideFrame } from './lib/panel-frames.ts';
import { loadSave } from './lib/province-frames.ts';
import { hasT3, t3Frame, t3Json } from './lib/tails3.ts';

const SET_SLAVES = 0xb; // число: набор Alt+s (FUN_081de5d0 case 0xb — рабы)
const S6 = '5-core/saves/s6-year/X.tsg';
const SLIDER_STRIP = { x: 650, y: 192, w: 145, h: 14 }; // число: полоса ползунка блока значков (eps.raw в (663, 197)) с запасом

describe('блок значков каст: s6-year против эталона (этап 40)', () => {
  it.runIf(hasT3('oracle', 'e40-s6', 's4.png'))('рамка s6-year: 6 каст, значение при входе 1 (копейщики за левым краем) — кадр = эталону', async () => {
    const st = loadSave(S6);
    const sel = t3Json<{ index: number }[]>('s6-band-selected.json').map(m => m.index);
    let p = panelsIdle(true);
    const c0 = await panelCtx(st);
    p = menSliderStep(p, c0, sel);
    expect(p.menSlider?.value).toBe(1); // ✅ память эталона: cVOManBar +0xf4 = 1 после рамки
    expect(p.menSlider?.attached).toBe(true); // 6 каст — ползунок в дереве ✅ память
    const c = await panelCtx(st, { selectedMen: sel, menScroll: { value: p.menSlider!.value!, thumb: p.menSlider!.thumb ?? 0 } });
    const f = await sideFrame(c, { open: true, child: 'men' });
    dump('tails3-s6-band', f);
    const d = diffArea(f, t3Frame('e40-s6', 's4'), SIDE_AREA);
    expect(d.residual).toBe(0);
    expect(MEN_ENTRY_VALUE).toBe(1); // число: FUN_080cbc40 — +0xf4 = 1
  });
  it.runIf(hasT3('oracle', 'e40-gone', 'f1.png'))('первый вход, Alt+s (одна каста — рабы): ползунка нет — полоса над значками = эталону', async () => {
    const st = loadSave(S6);
    const sel = keySelect(st.save.game.realm.provinces.items[PROVINCE]!, 0, SET_SLAVES, false, []).slots.filter((i): i is number => i !== null); // Alt+s (набор 0xb) — как у эталона
    // у эталона в значке 61, у порта Alt+s даёт 59 — состав выделения после входа (выселение из построек при входе — этап 39) ❓;
    // поэтому сверяется полоса ползунка над значками (eps.raw 117 × 8 в (663, 197) и бегунок), не весь блок
    expect(sel.length).toBeGreaterThan(3);
    const p = menSliderStep(panelsIdle(true), await panelCtx(st), sel);
    expect(p.menSlider?.attached).toBe(false); // ✅ память эталона: родитель ползунка +0xc = 0
    const c = await panelCtx(st, { selectedMen: sel, menScroll: { value: p.menSlider!.value!, thumb: p.menSlider!.thumb ?? 0 } });
    const f = await sideFrame(c, { open: true, child: 'men' });
    dump('tails3-s6-slaves', f);
    expect(diffArea(f, t3Frame('e40-gone', 'f1'), SLIDER_STRIP).residual).toBe(0);
  });
});
