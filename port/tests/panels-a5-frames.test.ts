// Кусок А5 этапа 14: доп. панели людей и окно работ наместника против кадров эталона. Кадры — stages/14-panels/src/
// frames_province.py, наборы a5-new (новая партия) и a5-s6-year (oracle/s6-year@X): люди из консоли разработчика (группа
// Comm1 + лучники + мечники → GROUP → ведущий со строем и UNGROUP; пять каст — ползунок блока значков; жрец — заклинания;
// погонщик + ламы → GROUP — числа груза; Comm1 с двумя предметами), наместник → Province Info (кнопка, окно работ).
// Состояние порта — сохранение в конце прогона (work/14-panels/frames/<набор>/save.tsg). Люди, созданные консолью, получают
// свободные номера — выделение берётся по признакам (каста, отряд, полные HP/ST, без опыта), панель от выбора одинаковых
// людей не зависит.
import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { menOf, type GameState, type Man } from '../src/core/index.ts';
import { infoValueRects, type PanelUi } from '../src/view/panels/index.ts';
import type { Rect } from '../src/view/index.ts';
import { workDir } from './lib/data.ts';
import { diffArea, dump, infoFrame, panelCtx, panelFrame, PROVINCE, SIDE_AREA, sideFrame } from './lib/panel-frames.ts';
import { loadSave } from './lib/province-frames.ts';

const SETS = ['a5-new', 'a5-s6-year'] as const;
const saveOf = (set: string) => join('14-panels/frames', set, 'save.tsg');
const have = (set: string) => existsSync(join(workDir(), saveOf(set)));

const COMM = 10, ARCHER = 6, SWORD = 26, SPEAR = 1, FARMER = 15, SLAVE = 25, BUILDER = 8, DRIVER = 0x1e, LAMA = 0x1c; // число: касты (CASTES)
const PRIESTS = [21, 22]; // число: Moon / Star priest (консоль: moonpriest, starpriest)

/** Выделения кадров по признакам (сохранение — конец прогона). */
function picks(st: GameState): Record<string, number[]> {
  const p = st.save.game.realm.provinces.items[PROVINCE]!;
  const groups = p.men[0]!.groups;
  const inGroup = new Set(groups.flatMap(g => [g.leader.index, ...g.members.map(m => m.index)]));
  const used = new Set<number>();
  const fresh = (caste: number): number => { // новый человек из консоли: полные HP/ST, без опыта, не в отряде
    const m = menOf(p.men[0]!).filter(x => x.caste === caste && !used.has(x.index) && !inGroup.has(x.index) && x.xp === 0 && x.cur[0] === x.max[0] && x.cur[1] === x.max[1])
      .sort((a, b) => b.index - a.index)[0];
    if (!m) throw new Error(`нет нового человека касты ${caste}`);
    used.add(m.index);
    return m.index;
  };
  const sq = groups.find(g => g.leader.caste === COMM && g.members.map(m => m.caste).sort((a, b) => a - b).join() === [ARCHER, ARCHER, SWORD, SWORD].join());
  const drv = groups.find(g => g.leader.caste === DRIVER && g.members.length === 2 && g.members.every(m => m.caste === LAMA)); // число: две ламы
  const items = menOf(p.men[0]!).find((m: Man) => m.caste === COMM && m.items.length === 2); // число: два предмета
  if (!sq || !drv || !items) throw new Error('нет отряда / погонщика / Comm1 с предметами');
  const L = sq.leader.index;
  const priest = menOf(p.men[0]!).filter(m => PRIESTS.includes(m.caste) && m.sphere !== 5).sort((a, b) => b.index - a.index)[0]!; // число: сфера 5 — не жрец
  return {
    'grp3': [L, ...sq.members.map(m => m.index)],
    'lead-sq': [L],
    'grp-sq': [L, fresh(SPEAR), fresh(FARMER)],
    'grp5': [fresh(ARCHER), fresh(SPEAR), fresh(FARMER), fresh(SLAVE), fresh(BUILDER)],
    'priest': [priest.index],
    'drv-grp': [drv.leader.index, ...drv.members.map(m => m.index)],
    'driver': [drv.leader.index],
    'items': [items.index],
  };
}

interface Case { frame: string; ui?: Partial<PanelUi>; why: string }
/** menSliderGone — ползунок блока значков снят историей интерфейса (FUN_080cd200 помечает его при ≤ 3 кастах, в том числе
 *  при 0; снимается, видимо, при обходе дерева после модального окна — консоли или Province Info ❓): во всех кадрах А5
 *  (после консоли) при ≤ 3 кастах его нет ✅, в кадрах men наборов panels-* (без консоли и Info до них) — есть ✅. */
const CASES: Case[] = [
  { frame: 'grp3', ui: { menSliderGone: true }, why: 'группа Comm1 + 2 лучника + 2 мечника: GROUP (SelectedMen_CanFormSquad)' },
  { frame: 'lead-sq', why: 'после GROUP — один ведущий: панель строя FUN_080de8d0, UNGROUP одного (0xd, 0xad)' },
  { frame: 'grp-sq', ui: { menSliderGone: true }, why: 'рамка вокруг отряда: выделен только ведущий + 2 новые касты; UNGROUP (FUN_081c4bb0)' },
  { frame: 'grp5', why: 'пять каст: ползунок eps/gomboc (FUN_080cd200), видны 3 значка, стрелок нет' },
  { frame: 'priest', ui: { menSliderGone: true }, why: 'жрец: панель заклинаний FUN_080d0060 (vker, 4 кнопки сферы, нажата 0)' },
  { frame: 'drv-grp', ui: { menSliderGone: true }, why: 'погонщик + 2 ламы: 2 касты + пустой значок (FUN_080cb910), GROUP' },
  { frame: 'driver', why: 'погонщик с ламами: cVOLamaDriverPanel (Σ груза подчинённых), UNGROUP' },
  { frame: 'items', why: 'Comm1 с двумя предметами: cVOMagicItemPanel (mibor, картинка предмета Alfa/copy), строй' },
];

/** Остатки (пикс.) — прогон 2026-11-13 (manifest-frames-province.sha256). */
export const RESIDUAL_A5: Readonly<Record<string, number>> = { // число: записанные остатки (out/scenarios.md)
};

const CURSOR: Rect = { x: 684, y: 574, w: 64, h: 26 }; // число: курсор на нижней полосе (PARK)
const BAR: Rect = { x: 0x9a, y: 0x241, w: 0x1e6, h: 0x16 }; // число: бегущая строка полосы (BAR_TEXT этапа 6)

describe('А5: доп. панели людей против кадров эталона', () => {
  for (const set of SETS) {
    for (const k of CASES) {
      it.runIf(have(set))(`${set}/${k.frame}`, async () => {
        const st = loadSave(saveOf(set));
        const sel = picks(st)[k.frame]!;
        const c = await panelCtx(st, { selectedMen: sel, ...k.ui });
        const f = await sideFrame(c, { open: true, child: 'men' });
        dump(`${set}-${k.frame}`, f);
        const d = diffArea(f, panelFrame(set, k.frame), SIDE_AREA);
        const key = `${set}/${k.frame}`;
        console.log(`${key}: ${d.matched}/${d.total}, остаток ${d.residual} ${JSON.stringify(d.box)} — ${k.why}`);
        expect(d.residual, k.why).toBe(RESIDUAL_A5[key] ?? 0);
      });
    }
    for (const [frame, on] of [['gov-info', 0], ['gov-on', 1]] as const) {
      it.runIf(have(set))(`${set}/${frame}`, async () => {
        const st = loadSave(saveOf(set));
        // сохранение — после нажатия кнопки наместника (governorOn = 1); кадр gov-info — до нажатия
        st.save.game.realm.provinces.items[PROVINCE]!.governorOn = on;
        const c = await panelCtx(st);
        const f = infoFrame(c);
        dump(`${set}-${frame}`, f);
        const d = diffArea(f, panelFrame(set, frame), { x: 0, y: 0, w: 800, h: 600 }, [...infoValueRects(c).map(v => v.rect), BAR, CURSOR]);
        const key = `${set}/${frame}`;
        console.log(`${key}: ${d.matched}/${d.total}, маски ${d.masked}, остаток ${d.residual} ${JSON.stringify(d.box)}`);
        expect(d.residual, 'Province Info с наместником вне полей чисел правил').toBe(RESIDUAL_A5[key] ?? 0);
      });
    }
  }
});
