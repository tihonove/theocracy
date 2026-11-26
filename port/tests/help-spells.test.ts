// Этап 31, кусок А: подсказки кнопок заклинаний жреца и кнопок предметов, буфер подсказки портрета.
//   Формула цены — SpellPanel_Build 0x80d14c0 (theocracy.real, cVOSelectedMan.c): локальная таблица 36 цен = selap *_MannaCost
//   (stages/4-balance/out/balance/params.tsv, [Spell_Cost_And_ConcTime], «080d14c0 SpellPanel_Build [r]»), места 21/22 переставлены.
//   Строка — sprintf(BLDTEXT____manna «%s - %d mana - %s», имя (таблица DAT_085b2980), цена, описание (DAT_085b2620)).
//   Предметы — cVOMagicItemPanel::vslot2 0x80d2a20: +0x50 кнопки = текст записи item+0xc (cMI_* ctor; записи — FUN_082004b0).
//   Портрет — FUN_080c6810 (cVOManInfo.c): общий буфер DAT_085a5c60 (app/charinfo.ts).
// Сверка с памятью эталона — tests/help-panels.test.ts (a5-new-priest, a5-new-items — 0 расхождений).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defaultParams, loadGame, menOf, type GameState, type Man, type Params } from '../src/core/index.ts';
import { spellPanelCost, magicPanelValues } from '../src/app/magic-values.ts';
import { charinfoIdle, charinfoStep } from '../src/app/charinfo.ts';
import { AppSession } from '../src/app/session.ts';
import { msgBarShown } from '../src/app/msgbar.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { itemNameKey, MI_KEYS, MI_SMALL, spellDescKey, spellHelp, spellNameKey } from '../src/view/panels/province/man-extra.ts';
import { manClass, type PanelCtx } from '../src/view/panels/index.ts';
import { gameFile, workDir } from './lib/data.ts';
import { panelCtx } from './lib/panel-frames.ts';

const init = (): GameState => loadGame(gameFile('data/campaign/init.dat'));
const KEY = ['Sun', 'Moon', 'Star', 'Nature', 'Soul'];

describe('цена в подсказке кнопки заклинания (SpellPanel_Build 0x80d14c0)', () => {
  const P = defaultParams();
  it('кнопка i сферы s — <Сфера><i+1>_MannaCost; у Природы кнопки 3 и 4 — Nature5 и Nature4 (local_d0 ← 0x84c7b80, local_cc ← 0x84c7b7c)', () => {
    for (let s = 0; s < KEY.length; s++)
      for (let i = 0; i < 6; i++) { // число: 6 кнопок верховного
        const n = s === 3 && i === 3 ? 5 : s === 3 && i === 4 ? 4 : i + 1; // число: перестановка мест 21/22 (Природа)
        expect(spellPanelCost(s, i, P), `${KEY[s]} ${i}`).toBe(P[`${KEY[s]}${n}_MannaCost` as keyof Params]);
      }
  });

  it('числа selap.txt (params.tsv, effective): Луна 25, 25, 300, 300, 150, 500 (кнопки 0…3 ✅ память эталона, a5-new-priest); Природа 3/4 — 400/300', async () => {
    const S = (await AppSession.open(diskFiles())).params; // selap.txt игры (default — значения .data)
    expect([0, 1, 2, 3, 4, 5].map(i => spellPanelCost(1, i, S))).toEqual([25, 25, 300, 300, 150, 500]); // число: Moon1…6_MannaCost
    expect([3, 4].map(i => spellPanelCost(3, i, S))).toEqual([400, 300]); // число: Nature5, Nature4
  }, 60_000);

  it('цена — из модуля параметров (не константа): другая selap — другая цена; не жрец (сфера 5) — нет', () => {
    expect(spellPanelCost(1, 2, { ...P, Moon3_MannaCost: 777 })).toBe(777); // число: проба
    expect(spellPanelCost(5, 0, P)).toBeNull(); // число: сфера 5 — не жрец
    expect(spellPanelCost(0, 6, P)).toBeNull(); // число: кнопки 0…5
  });
});

describe('строка кнопки заклинания: «%s - %d mana - %s» (BLDTEXT____manna)', () => {
  it('ключи имени и описания: sun1…soul6; у Природы на кнопках 3/4 — natural5 / natural4 (Locale_InitStaticTexts 0x8118910)', () => {
    expect(spellNameKey(1, 2)).toBe('moon3');
    expect(spellDescKey(1, 2)).toBe('moon3_desc');
    expect([0, 1, 2, 3, 4, 5].map(i => spellNameKey(3, i))).toEqual(['natural1', 'natural2', 'natural3', 'natural5', 'natural4', 'natural6']);
    expect(spellNameKey(2, 0)).toBe('star1');
  });

  it('жрец Луны: строка как в памяти эталона; без источника цены (магия — заглушка) строки нет', async () => {
    const st = init();
    const c = await panelCtx(st, {});
    c.values = magicPanelValues(defaultParams());
    const p = st.save.game.realm.provinces.items[c.province]!;
    const m = menOf(p.men[0]!).find(x => x.caste === 25)!; // число: раб
    m.caste = 21; m.casteField = 21; m.sphere = 1; // число: жрец Луны
    c.ui = { ...c.ui, selectedMen: [m.index] };
    expect(spellHelp(c, 1, 2)).toBe('White Wind - 300 mana - Attack spell - Select a region to cast this spell'); // ✅ help-panels a5-new-priest
    expect(spellHelp(c, 1, 0)).toBe('Anger of the Moon - 25 mana - Attack spell - Select an enemy unit to cast this spell');
    expect(spellHelp({ ...c, values: {} } as PanelCtx, 1, 2)).toBeNull();
  }, 60_000);
});

describe('кнопки предметов: имя предмета MI_* (cVOMagicItemPanel::vslot2 0x80d2a20)', () => {
  it('таблица тип → ключ: 51 запись (0 — MI_DEFAULT), порядок дескрипторов FUN_082004b0 = MI_SMALL; heroes-items.md §2', async () => {
    expect(MI_KEYS).toHaveLength(MI_SMALL.length);
    const app = await AppSession.open(diskFiles());
    for (const k of MI_KEYS) expect(app.res.sdb().entries.some(e => e.key === k), k).toBe(true);
    // числа: типы из heroes-items.md §2 (ML 1, SI 9, AF 14, SG 32, MBH 50) — ✅ ML и AF память эталона (a5-new-items)
    expect([1, 9, 14, 32, 50].map(t => app.res.str(itemNameKey(t)))).toEqual(['Mask of the Brave', 'Immortal Shield', 'Axe of Flame', 'Grappling Spears', 'Bone Horn']); // число: типы
    expect(itemNameKey(0)).toBe('MI_DEFAULT');
    expect(itemNameKey(99)).toBe('MI_DEFAULT'); // число: вне таблицы
  }, 60_000);

  it('cMitemObj с предметом: имя (vslot44 0x8242a90) — MI_* предмета; без предмета — manname_magicitem', () => {
    const base = { caste: 5, isHighPriest: 0 } as unknown as Man; // число: каста cMitemObj
    expect(manClass({ ...base, mitem: { unk: 0, item: { type: 14, flag: 1, handle: 0 } } } as Man).name).toBe('MI_AF'); // число: тип 14
    expect(manClass({ ...base, mitem: { unk: 0, item: null } } as Man).name).toBe('manname_magicitem');
  });
});

describe('подсказка портрета — имя последнего вызова FUN_080c6810 (app/charinfo.ts)', () => {
  const man = (index: number, caste: number) => ({ index, caste, isHighPriest: 0 } as unknown as Man);
  const comm = man(10, 10), archer = man(11, 6); // число: Comm1, лучник
  const item = { ...man(12, 5), mitem: { unk: 0, item: { type: 14, flag: 1, handle: 0 } } } as Man; // число: cMitemObj с Axe of Flame
  it('выделение одного — его имя; затем курсор на предмет — имя предмета; выделение не менялось — имя остаётся', () => {
    let c = charinfoStep(charinfoIdle(), comm, null);
    expect(c.name).toBe(manClass(comm).name);
    c = charinfoStep(c, comm, item);
    expect(c.name).toBe('MI_AF');
    c = charinfoStep(c, comm, null);
    expect(c.name).toBe('MI_AF'); // ✅ эталон: портрет Comm1 — «Axe of Flame - Click here…»
  });
  it('тот же под курсором — без нового вызова (+0x90c); ушёл и вернулся — снова; новое выделение одного — снова (+0x42d0)', () => {
    let c = charinfoStep(charinfoIdle(), comm, archer);
    expect(c.name).toBe(manClass(archer).name); // в одном кадре: сначала выделение, затем наведённый
    c = charinfoStep(c, archer, archer);
    expect(c.name).toBe(manClass(archer).name);
    c = charinfoStep(c, comm, archer);
    expect(c.name).toBe(manClass(comm).name); // выделение сменилось, наведённый тот же — вызова нет
    c = charinfoStep(charinfoStep(c, null, null), comm, null);
    expect(c.name).toBe(manClass(comm).name); // 0 выделенных → +0x42d0 = 0 → снова вызов
  });
});

describe('лаборатория: состояния built/help-spell-*, help-item-hero (вид msgbar, men=, at=)', () => {
  it('не меньше 3 состояний; курсор на кнопке — строка в полосе', async () => {
    const { HELP_SPELL_STATES, HELP_PRIEST, HELP_HERO } = await import('../states/built/help-spells.ts');
    const { msgBarLabRender, msgBarLabOpts, msgBarStatus } = await import('../src/app/msgbar-lab.ts');
    expect(HELP_SPELL_STATES.length).toBeGreaterThanOrEqual(3); // число: состояний куска
    const app = await AppSession.open(diskFiles());
    const env = { params: app.params } as Parameters<(typeof HELP_SPELL_STATES)[number]['build']>[1];
    const values = magicPanelValues(app.params);
    const cases: [string, string, string][] = [
      ['help-spell-moon', `men=${HELP_PRIEST}&at=709,447`, 'White Wind - 300 mana - Attack spell - Select a region to cast this spell'],
      ['help-spell-sun-high', `men=${HELP_PRIEST}&at=756,489`, 'Ring of Flame - 500 mana - Attack spell - Select a region to cast this spell'],
      ['help-spell-nature-high', `men=${HELP_PRIEST}&at=709,489`, 'Help from Nature - 400 mana - Defence spell that works on your units - Select one of your units to cast this spell'],
      ['help-item-hero', `men=${HELP_HERO}&at=680,390`, 'Immortal Shield'],
      ['help-item-hero', `men=${HELP_HERO}&at=750,390`, 'Grappling Spears'],
    ];
    for (const [id, q, text] of cases) {
      const st = HELP_SPELL_STATES.find(x => x.id === id)!.build(init(), env);
      const o = { ...msgBarLabOpts(new URLSearchParams(q), {}), values };
      const r = await msgBarLabRender(diskFiles(), st, o);
      expect(msgBarShown(r.bar), `${id} ${q}`).toEqual({ help: text });
      expect(msgBarStatus(st, o, r.bar)).toContain(`подсказка «${text}»`);
    }
    // магия — заглушка (адрес без modules=magic=original): у кнопки заклинания своей строки нет — строка панели («NULL», фон)
    const st = HELP_SPELL_STATES.find(x => x.id === 'help-spell-moon')!.build(init(), env);
    const r = await msgBarLabRender(diskFiles(), st, msgBarLabOpts(new URLSearchParams(`men=${HELP_PRIEST}&at=709,447`), {}));
    expect(msgBarShown(r.bar)).toBeNull();
  }, 120_000);
});

// Кадры полосы эталона (stages/31-ui-tails-2/src/help_spell_frames.py; приём — help_panels.py frames этапа 24): курсор на кнопке
// заклинания / предмета / портрете — нижняя полоса 100 % при строке +0x78 из памяти и одном из +0x84 между метками до/после.
describe('кадры полосы эталона: заклинания и предметы (help_spell_frames.py)', () => {
  const FR = join(workDir(), '31-ui-tails-2/help-spells/frames'), idx = join(FR, 'index.json');
  interface Shot { png: string; scene: string; at: [number, number]; before: { help?: string | null; same?: number }; after: { same?: number } }
  it.skipIf(!existsSync(idx))('нижняя полоса — 100 % на каждом кадре; есть строка заклинания «… mana …» и предмета', async () => {
    const { decodePng } = await import('@loaders/node/pngread.ts');
    const { msgBarEmpty, msgBarHover, msgBarTick, paintMsgBar } = await import('../src/app/msgbar.ts');
    const { msgBarLabFrame } = await import('../src/app/msgbar-lab.ts');
    const { diffArea } = await import('./lib/panel-frames.ts');
    const { LOCALE_SDB } = await import('../src/view/index.ts');
    const { msgBarFiles } = await import('../src/view/province/index.ts');
    const files = diskFiles(), app = await AppSession.open(files);
    await app.res.load([LOCALE_SDB, ...msgBarFiles()]);
    const base = await msgBarLabFrame(files, init(), {}, msgBarEmpty());
    const BAR = { x: 0, y: 0x240, w: 800, h: 24 }; // число: cVOProvMsgBar (0, 0x240), 800×24
    const shots = JSON.parse(readFileSync(idx, 'utf8')) as Shot[];
    const out: string[] = [], texts: string[] = [];
    for (const x of shots) {
      const b = readFileSync(join(FR, x.png)), ref = decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
      const raw = x.before.help ?? null, text = raw === 'NULL' ? null : raw;
      const lo = Math.min(x.before.same ?? 0, x.after.same ?? 0), hi = Math.max(x.before.same ?? 0, x.after.same ?? 0);
      let hit: number | null = null;
      for (let s = (x.after.same ?? 0) < (x.before.same ?? 0) ? 0 : lo; s <= hi && hit === null; s++) {
        const f = { ...base, px: new Uint16Array(base.px) };
        paintMsgBar(f, app.res, { ...msgBarTick(msgBarHover(msgBarEmpty(), text ? { id: text, text } : null, true)), same: s });
        if (diffArea(f, ref, BAR).residual === 0) hit = s;
      }
      out.push(`${x.png}: «${text}» +0x84 ${hit ?? 'нет'}`);
      expect(hit, out.join('\n')).not.toBeNull();
      if (text) texts.push(text);
    }
    if (process.env.THEO_HELP_LOG) console.log(out.join('\n'));
    expect(texts.some(t => / - \d+ mana - /.test(t)), out.join('\n')).toBe(true);
    expect(texts, out.join('\n')).toContain('Axe of Flame');
  }, 300_000);
});
