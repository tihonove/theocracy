// Лаборатория магии (этап 9, критерий 4): виды `magic` (применение заклинания в провинции) и `magic-pyramid` (пирамида)
// — src/app/magic-lab.ts — на состояниях этапа (states/built/magic.ts) на заглушках остальных модулей: открываются, кадр не
// пуст, таблицы = состоянию; связка «кнопка панели заклинаний → выбор → правая кнопка по цели → cast» (app/magic-orders.ts),
// кнопки пирамиды → sacrifice / ceremony, ход Realm → приток маны; заклинания на кадре (app/magic-view.ts); числа панелей
// (app/magic-values.ts); страница игры — тот же код (AppSession); снимки таблиц и кадров — регрессия.
import { describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CASTES, homeProvince, menOf, saveGame, type Command, type Man } from '../src/core/index.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { formatAddress, parseAddress } from '../src/lab/address.ts';
import { openSession, type Session } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { MAGIC_STATES } from '../states/built/magic.ts';
import {
  castReady, labValues, magicFrameClick, magicLabFrame, magicPyramidView, magicSelection, magicTablesHtml, magicView, pyramidCommand,
  pyramidFrameClick, pyramidLabFrame, pyramidLabOpts, pyramidOfView, pyramidTablesHtml, realAddress, spellButtonsOf, spellsTableHtml,
} from '../src/app/magic-lab.ts';
import { panelSpellCommand, selectedSpell, spellButton, spellOrderAt, spellTargetFor, type SpellSelection } from '../src/app/magic-orders.ts';
import { ceremonyButton, magicPanelValues, magicReal, manaRow, pyramidRows, withMagicValues } from '../src/app/magic-values.ts';
import { spellFiles, spellSprite, ufoSprites } from '../src/app/magic-view.ts';
import { combatLabOpts, sendAndStep } from '../src/app/combat-lab.ts';
import { rightClickTarget, type OrderCtx } from '../src/app/combat-orders.ts';
import { AppSession, slotPath } from '../src/app/session.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { click, OWN_PROVINCE_AT } from './lib/port-saves.ts';
import { panelLabCtx } from '../src/app/panel-lab.ts';
import { panelRegions, STUB_VALUES, type PanelCtx } from '../src/view/panels/index.ts';
import { mapWindow, peopleOnScreen, sceneMap, screenFiles, WIN_PANEL, type Pt } from '../src/view/province/index.ts';
import { PHASE, type ActiveSpell } from '../src/magic/index.ts';
import type { Frame } from '../src/view/index.ts';

const src: StateSource = {
  files: diskFiles(),
  async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; },
  human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const PROV = 25; // число: провинция состояний этапа (Halls of Freedom)
const REAL = `modules=combat=original,magic=original&cmd=enterProvince:province=${PROV}`;
const open = (q: string) => openSession(cat, src, parseAddress(q));
/** Вид magic с настоящими боем и магией, провинция открыта, t тактов. */
const real = (id: string, t = 1) => open(`view=magic&state=built/${id}&${REAL}&t=${t}`);
const IDS = MAGIC_STATES.map(b => b.id);
const PRIEST_IDS = IDS.filter(id => !id.startsWith('magic-pyramid') && id !== 'magic-sacrifice' && id !== 'magic-ceremony');
const PYR_IDS = IDS.filter(id => !PRIEST_IDS.includes(id));
const prov = (s: Session) => homeProvince(s.state.save);
const allMen = (s: Session): Man[] => prov(s).men.flatMap(l => (l ? menOf(l) : []));
const manOf = (s: Session, i: number): Man => allMen(s).find(m => m.index === i)!;
const nonBlack = (px: Uint16Array) => px.reduce((a, v) => a + (v ? 1 : 0), 0);
const sha = (f: Frame) => createHash('sha256').update(f.px).digest('hex');

async function orderCtx(s: Session): Promise<{ ctx: OrderCtx; app: AppSession }> {
  const app = await AppSession.open(s.files), p = prov(s);
  await app.res.load(screenFiles(p));
  return { app, ctx: { res: app.res, province: p, index: PROV, playerTribe: 0, grid: sceneMap(app.res, p).grid } };
}
/** Точка экрана, где человек — под курсором (+0x40e44, FUN_081dd510: рамка спрайта, из нескольких — последний по обходу; этап 40,
 *  кусок Г — приказ заклинания берёт его, а не клетку ног): от клетки ног вверх по рамке (камера вида — на выделенных). */
async function screenOf(s: Session, sel: readonly number[], m: Man): Promise<{ pt: Pt; cam: Pt }> {
  const o = await combatLabOpts(s.files, s.state, PROV, sel), cam = { x: o.x!, y: o.y! };
  const c = peopleOnScreen(prov(s), cam, WIN_PANEL).find(x => x.man === m)!.c;
  const { ctx } = await orderCtx(s);
  for (let dy = 0; dy > -40; dy -= 2) for (let dx = 0; dx <= 8; dx += 2) for (const sx of [1, -1]) { // число: поиск по рамке человека (пикс.)
    const pt = { x: c.x + sx * dx, y: c.y + dy };
    if (rightClickTarget(ctx, pt, cam, WIN_PANEL, false).man?.index === m.index) return { cam, pt };
  }
  throw new Error(`человек ${m.index} не под курсором ни в одной точке рамки`);
}

describe('состояния этапа и виды', () => {
  it('состояний этапа не меньше 10, все — в out/how-to-run.md; виды зарегистрированы', () => {
    expect(IDS.length).toBeGreaterThanOrEqual(10);
    expect(IDS.every(id => id.startsWith('magic-'))).toBe(true);
    const doc = readFileSync(join(import.meta.dirname, '../../stages/9-magic/out/how-to-run.md'), 'utf8');
    expect(IDS.filter(id => !doc.includes(`state=built/${id}`))).toEqual([]);
    expect(findView('magic')?.title).toMatch(/заклинан/);
    expect(findView('magic-pyramid')?.title).toMatch(/пирамид/);
  });

  it.each(IDS)('%s: вид magic на заглушках всех модулей — открывается, ссылка на настоящие бой и магию', async id => {
    const s = await open(`view=magic&state=built/${id}&t=2`);
    for (const a of ['economy', 'combat', 'magic', 'realm', 'ai', 'missions'] as const) expect(s.modules[a].impl, a).toBe('stub');
    expect(castReady(s)).toBe(false);
    const sel = magicSelection(s.state, PROV), sp: SpellSelection = new Map();
    const f = await magicLabFrame(s, PROV, sel, sp);
    expect(nonBlack(f.px)).toBeGreaterThan(800 * 500); // число: кадр почти весь не чёрный
    const html = magicTablesHtml(s, PROV, sel, sp);
    expect(html).toContain('id="mg-stub"');
    expect(html).toContain('mg-closed');
    const a = parseAddress(realAddress(s, PROV).replace(/^\?/, ''));
    expect(a.modules).toMatchObject({ combat: 'original', magic: 'original' });
    expect(a.cmds?.[0]?.cmd).toEqual({ type: 'enterProvince', province: PROV });
  });

  it.each(PRIEST_IDS)('%s: вид magic с боем и магией — жрец выделен, его заклинания, мана, люди', async id => {
    const s = await real(id);
    expect(castReady(s)).toBe(true);
    for (const a of ['economy', 'realm', 'ai', 'missions'] as const) expect(s.modules[a].impl, a).toBe('stub');
    const sel = magicSelection(s.state, PROV);
    expect(sel).toHaveLength(1);
    const pr = manOf(s, sel[0]!);
    expect(pr.sphere).toBeLessThan(5); // число: жрец сферы 0…4
    const btns = spellButtonsOf(pr, s);
    expect(btns).toHaveLength(pr.isHighPriest ? 6 : 4); // число: кнопок обычного / верховного
    const html = magicTablesHtml(s, PROV, sel, new Map());
    expect(html).not.toContain('mg-stub');
    expect(html).toContain(`data-spell="${btns[0]!.button}"`);
    const mana = manaRow(s.state, 0);
    expect(html).toContain(`<td data-k="mana-0">${mana[0]}</td>`);
    const f = await magicLabFrame(s, PROV, sel, new Map());
    expect(nonBlack(f.px)).toBeGreaterThan(800 * 500); // число: кадр почти весь не чёрный
  });

  it('этап 50, п. 16: «внутри» строки пирамиды — по занятым слотам (дыры не в счёт)', async () => {
    const s = await open(`view=magic-pyramid&state=built/${PYR_IDS[0]}&modules=magic=original&game=pause`);
    const bld = pyramidOfView(s.state, PROV)!;
    const b = prov(s).buildings.find(x => x.index === bld)!;
    const n = b.workers.filter(i => i !== 0).length;
    b.workers = [0, ...b.workers]; // число: дыра в слоте 0
    expect(pyramidRows(s.state, PROV, s.params, String).find(r => r.index === bld)!.inside).toBe(n);
  });
  it.each(PYR_IDS)('%s: вид magic-pyramid с настоящей магией (остальное — заглушки)', async id => {
    const s = await open(`view=magic-pyramid&state=built/${id}&modules=magic=original&game=pause`);
    expect(s.modules.combat.impl).toBe('stub');
    const bld = pyramidOfView(s.state, PROV);
    expect(bld).not.toBeNull();
    const rows = pyramidRows(s.state, PROV, s.params, String);
    expect(rows.map(r => r.index)).toContain(bld);
    const f = await pyramidLabFrame(s, PROV, bld);
    expect(nonBlack(f.px)).toBeGreaterThan(800 * 500); // число: кадр почти весь не чёрный
    expect(pyramidTablesHtml(s, PROV, bld)).toContain(`<tr data-b="${bld}" class="sel">`);
    // на заглушке магии — тоже открывается (кнопки панели — поля todo)
    const st = await open(`view=magic-pyramid&state=built/${id}`);
    expect(pyramidTablesHtml(st, PROV, bld)).toMatch(/заглушка/);
    expect(nonBlack((await pyramidLabFrame(st, PROV, bld)).px)).toBeGreaterThan(800 * 500); // число: кадр почти весь не чёрный
  });
});

describe('приказ заклинания: кнопка → выбор → правая кнопка по цели → cast', () => {
  it('Sun: кнопка 1 Sacred Fire (по врагу) — выбор; правая по врагу — cast; жрец колдует, мана −30, опыт +9, урон', async () => {
    const s = await real('magic-sun');
    const { ctx } = await orderCtx(s);
    const sel = magicSelection(s.state, PROV), sp: SpellSelection = new Map();
    const pr = manOf(s, sel[0]!), foe = allMen(s).find(m => m.tribe === 1)!;
    expect(spellButton(ctx, sel, 0, sp)).toEqual([]); // цель нужна — только выбор
    expect(sp.get(pr.index)).toBe(0);
    expect(selectedSpell(pr, sp)).toBe(1);
    expect(spellTargetFor(sp)(pr)).toBe(2); // число: курсор spellcast по врагу (тип цели 2)
    const { pt, cam } = await screenOf(s, sel, foe);
    const cmds = spellOrderAt(ctx, sel, pt, cam, WIN_PANEL, sp);
    expect(cmds).toEqual([{ type: 'cast', tribe: 0, province: PROV, caster: pr.index, spell: 1, target: foe.index }]); // команда 0x21 (после обычного приказа)
    const before = s.state.save.game.tribes[0]!.mana[0]!, xp = pr.xp;
    const ev = await sendAndStep(s, cmds!);
    expect(ev.map(e => e.type)).toContain('spellStarted');
    const p = prov(s);
    let drawn = 0, hit = 0;
    for (let i = 0; i < 200 && !s.log.some(r => r.events.some(e => e.type === 'spellEnded')); i++) {
      hit += s.step().filter(e => e.type === 'manHit' && (e as { kind?: string }).kind === 'spell').length;
      drawn = Math.max(drawn, ufoSprites(p).filter(u => u.file.includes('/spell/')).length);
    }
    expect(s.state.save.game.tribes[0]!.mana[0]).toBe(before - s.params.Sun1_MannaCost);
    expect(manOf(s, pr.index).xp - xp).toBe(Math.trunc((s.params.MANA_TO_EXPERIENCE_PERCENT * s.params.Sun1_MannaCost) / 100)); // число: проценты
    expect(hit).toBeGreaterThan(0);
    expect(drawn).toBeGreaterThan(0); // анимация sun1.sp0 на кадре
  });

  it('Sun: кнопка 2 Arms of the Father — без цели, приказ сразу; выбор возвращается на 1-ю кнопку', async () => {
    const s = await real('magic-sun');
    const { ctx } = await orderCtx(s);
    const sel = magicSelection(s.state, PROV), sp: SpellSelection = new Map();
    const cmds = spellButton(ctx, sel, 1, sp);
    expect(cmds).toEqual([{ type: 'cast', tribe: 0, province: PROV, caster: sel[0], spell: 2 }]);
    expect(sp.get(sel[0]!)).toBe(0); // vslot31
    expect((await sendAndStep(s, cmds)).map(e => e.type)).toContain('spellStarted');
  });

  it('Sun3 Daemon Ball — в клетку; по пустой земле и по врагу (его клетка); по своему — не заклинание', async () => {
    const s = await real('magic-high-sun');
    const { ctx } = await orderCtx(s);
    const sel = magicSelection(s.state, PROV), sp: SpellSelection = new Map(), pr = manOf(s, sel[0]!);
    spellButton(ctx, sel, 2, sp);
    const foe = allMen(s).find(m => m.tribe === 1)!;
    const f = await screenOf(s, sel, foe);
    expect(spellOrderAt(ctx, sel, f.pt, f.cam, WIN_PANEL, sp)).toEqual([{ type: 'cast', tribe: 0, province: PROV, caster: pr.index, spell: 3, x: foe.x, y: foe.y }]);
    spellButton(ctx, sel, 2, sp);
    const land = spellOrderAt(ctx, sel, { x: 40, y: 60 }, f.cam, WIN_PANEL, sp); // число: точка экрана — край карты (земля)
    expect(land?.[0]).toMatchObject({ type: 'cast', spell: 3 });
    spellButton(ctx, sel, 3, sp); // Sun4 — по своему: по врагу не заклинание
    expect(spellOrderAt(ctx, sel, f.pt, f.cam, WIN_PANEL, sp)).toEqual([]); // остаётся обычный приказ этапа 8
    const me = await screenOf(s, sel, pr);
    expect(spellOrderAt(ctx, sel, me.pt, me.cam, WIN_PANEL, sp)).toEqual([{ type: 'cast', tribe: 0, province: PROV, caster: pr.index, spell: 4, target: pr.index }]);
    spellButton(ctx, sel, 2, sp); // Sun3 по своему — в его клетку
    expect(spellOrderAt(ctx, sel, me.pt, me.cam, WIN_PANEL, sp)?.[0]).toMatchObject({ x: pr.x, y: pr.y });
    expect(spellOrderAt(ctx, [], me.pt, me.cam, WIN_PANEL, sp)).toEqual([]); // никого не выделено
  });

  it('без маны: приказ дан, заклинание удалено (предупреждение), мана не тронута', async () => {
    const s = await real('magic-no-mana');
    const { ctx } = await orderCtx(s);
    const sel = magicSelection(s.state, PROV), sp: SpellSelection = new Map();
    const ev = await sendAndStep(s, spellButton(ctx, sel, 1, sp));
    expect(ev.some(e => e.type === 'warning')).toBe(true);
    expect(s.state.save.game.tribes[0]!.mana[0]).toBe(0);
    expect(prov(s).magic?.spells ?? []).toEqual([]);
  });

  it('кнопка панели кадра (cVOSpellPanel) → выбор; панель рисует нажатой выбранную (место man.spellNo); щелчки по кадру', async () => {
    const s = await real('magic-moon');
    const sel = magicSelection(s.state, PROV), sp: SpellSelection = new Map();
    const app = await AppSession.open(s.files);
    const o = await combatLabOpts(s.files, s.state, PROV, sel);
    const pc = panelLabCtx(app, s.state, 'panel-man', { ...o, men: sel, values: labValues(s, sp) });
    const { provincePanelFiles } = await import('../src/view/panels/index.ts');
    await app.res.load(provincePanelFiles(pc, app.panels));
    const r = panelRegions(app.panels.men, pc).find(x => x.id === 'spell-2')!;
    const at = { x: r.rect.x + 2, y: r.rect.y + 2 }; // число: внутри кнопки
    const f0 = sha(await magicLabFrame(s, PROV, sel, sp));
    const res = await magicFrameClick(s, PROV, sel, sp, at, 0, false); // число: левая кнопка
    expect(res.cmds).toEqual([]);
    expect(sp.get(sel[0]!)).toBe(2); // White Wind выбран
    expect(sha(await magicLabFrame(s, PROV, sel, sp))).not.toBe(f0); // нажата кнопка 3
    // без цели (кнопка 2 Shield of the Sky) — приказ
    const r1 = panelRegions(app.panels.men, pc).find(x => x.id === 'spell-1')!;
    const c1 = await magicFrameClick(s, PROV, sel, sp, { x: r1.rect.x + 2, y: r1.rect.y + 2 }, 0, false); // число: внутри кнопки
    expect(c1.cmds).toEqual([{ type: 'cast', tribe: 0, province: PROV, caster: sel[0], spell: 8 }]);
    // правая кнопка по врагу (Moon1 — по врагу): обычный приказ FUN_081e0510 и за ним cast (команда 0x21; этап 40, кусок Г)
    const foe = allMen(s).find(m => m.tribe === 1)!;
    const fp = await screenOf(s, sel, foe);
    const c2 = await magicFrameClick(s, PROV, sel, sp, fp.pt, 2, false); // число: правая кнопка
    expect(c2.cmds.at(-1)).toEqual({ type: 'cast', tribe: 0, province: PROV, caster: sel[0], spell: 7, target: foe.index });
    expect(c2.cmds.slice(0, -1).map(c => c.type)).toEqual(['manMove']); // жрец не бьёт — «идти» к врагу (0x12), userCmd перепишет cast
    // левая по пустому месту — снять; по жрецу — выделить; Shift — добавить/убрать
    expect((await magicFrameClick(s, PROV, sel, sp, { x: 3, y: 40 }, 0, false)).sel).toEqual([]); // число: точка — край карты
    const me = await screenOf(s, sel, manOf(s, sel[0]!));
    const cam = { x: me.cam.x, y: me.cam.y };
    expect((await magicFrameClick(s, PROV, [], sp, me.pt, 0, false, cam)).sel).toEqual(sel);
    expect((await magicFrameClick(s, PROV, sel, sp, me.pt, 0, true, cam)).sel).toEqual([]);
    expect((await magicFrameClick(s, PROV, [], sp, me.pt, 0, true, cam)).sel).toEqual(sel);
  });

  it('на заглушке магии кнопка панели — заготовка ядра как есть (unhandled), правая — приказ этапа 8', async () => {
    const s = await open(`view=magic&state=built/magic-sun&modules=combat=original&cmd=enterProvince:province=${PROV}&t=1`);
    expect(castReady(s)).toBe(false);
    const sel = magicSelection(s.state, PROV), sp: SpellSelection = new Map();
    const foe = allMen(s).find(m => m.tribe === 1)!;
    const fp = await screenOf(s, sel, foe);
    const r = await magicFrameClick(s, PROV, sel, sp, fp.pt, 2, false); // число: правая кнопка
    // выделен один жрец Sun: cMan_JudasPriest vslot18/vslot19 = cMan::vslot18/19 (0x80ad2a0 / 0x80ad290: return 0) — FUN_081c20c0
    // «кто-то бьёт» = 0, и FUN_081e0510 (событие 2) даёт не атаку 0x1e, а «идти» 0x12 в клетку врага 📖 (этап 33, feedback-b.md)
    // (под точкой — последний по обходу FUN_081dd510 из врагов, чьи рамки её накрывают: тут сосед ниже)
    const c0 = r.cmds[0] as { type: string; x: number; y: number };
    expect(c0.type).toBe('manMove');
    expect(allMen(s).some(m => m.tribe === 1 && m.x === c0.x && m.y === c0.y)).toBe(true);
    expect(panelSpellCommand({ type: 'manStop', tribe: 0, province: PROV, men: sel }, null, sel, sp)).toBeNull();
    expect(panelSpellCommand({ type: 'cast', tribe: 0, province: PROV, spell: 0 }, null, sel, sp)).toEqual([]);
  });

  it('групповое Moon4 по командиру; призыв Moon6; смена племени Soul6; телепорт Soul5 — приказы исполняются', async () => {
    // Moon4 по командиру отряда
    {
      const s = await real('magic-group');
      const { ctx } = await orderCtx(s);
      const moon = allMen(s).find(m => m.caste === 21)!, lead = allMen(s).find(m => m.caste === CASTES.indexOf('Comm1'))!; // число: каста Moon-жреца 21
      const sp: SpellSelection = new Map();
      spellButton(ctx, [moon.index], 3, sp);
      const at = await screenOf(s, [moon.index], lead);
      const cmds = spellOrderAt(ctx, [moon.index], at.pt, at.cam, WIN_PANEL, sp)!;
      expect(cmds[0]).toMatchObject({ type: 'cast', spell: 10, target: lead.index });
      expect((await sendAndStep(s, cmds)).filter(e => e.type === 'unhandled')).toEqual([]);
    }
    // Moon6 (кнопка 6) — без цели
    {
      const s = await real('magic-summon');
      const { ctx } = await orderCtx(s);
      const sel = magicSelection(s.state, PROV), sp: SpellSelection = new Map();
      const cmds = spellButton(ctx, sel, 5, sp);
      expect(cmds[0]).toMatchObject({ type: 'cast', spell: 12 });
      expect((await sendAndStep(s, cmds)).filter(e => e.type === 'unhandled')).toEqual([]);
    }
    // Soul6 и Nature4 (White Collar — кнопка 5 у Природы)
    {
      const s = await real('magic-convert');
      const { ctx } = await orderCtx(s);
      const nat = allMen(s).find(m => m.caste === 23)!, soul = allMen(s).find(m => m.caste === 24)!; // число: касты жрецов Nature, Soul
      const sp: SpellSelection = new Map();
      expect(spellButton(ctx, [nat.index], 4, sp)[0]).toMatchObject({ spell: 22 });
      expect(spellButton(ctx, [soul.index], 5, sp)[0]).toMatchObject({ spell: 30 });
      expect(spellButton(ctx, [nat.index, soul.index], 1, sp).map(c => (c as { spell: number }).spell)).toEqual([20, 26]); // число: Ring of Love, Protecting Veil
    }
    // Soul5 — в клетку
    {
      const s = await real('magic-teleport');
      const { ctx } = await orderCtx(s);
      const sel = magicSelection(s.state, PROV), sp: SpellSelection = new Map();
      spellButton(ctx, sel, 4, sp);
      const f = await screenOf(s, sel, manOf(s, sel[0]!));
      expect(spellOrderAt(ctx, sel, { x: 40, y: 60 }, f.cam, WIN_PANEL, sp)?.[0]).toMatchObject({ type: 'cast', spell: 29 }); // число: точка — земля
    }
  });

  it('после Ring of Love: сопротивление −70 у жреца в таблице', async () => {
    const s = await real('magic-ring-of-love');
    const sel = magicSelection(s.state, PROV);
    expect(magicTablesHtml(s, PROV, sel, new Map())).toContain('<td data-k="magicRes">-70/-70/-70/-70/-70</td>');
  });
});

describe('пирамида: кнопки панели и команды, приток маны', () => {
  it('малая пирамида: +1 мана Sun за 2 суток Realm', async () => {
    const s = await open('view=magic-pyramid&state=built/magic-pyramid-small&modules=magic=original,economy=original');
    const m0 = manaRow(s.state, 0)[0]!;
    for (let d = 0; d < 3; d++) s.stepDay(); // число: суток
    expect(manaRow(s.state, 0)[0]! - m0).toBe(1);
    const h = await open('view=magic-pyramid&state=built/magic-pyramid-high&modules=magic=original,economy=original');
    for (let d = 0; d < 3; d++) h.stepDay(); // число: суток
    expect(manaRow(h.state, 0)[0]).toBe(3); // число: +1 в сутки
  });

  it('жертва: кнопка Sacrifice на кадре → команда sacrifice; рабы умирают, мана приходит', async () => {
    const s = await open('view=magic-pyramid&state=built/magic-sacrifice&modules=magic=original');
    const bld = pyramidOfView(s.state, PROV)!;
    const app = await AppSession.open(s.files);
    const o = await pyramidLabOpts(s, PROV, bld);
    const pc = panelLabCtx(app, s.state, 'panel-bld', o);
    const { provincePanelFiles } = await import('../src/view/panels/index.ts');
    await app.res.load(provincePanelFiles(pc, app.panels));
    const r = panelRegions(app.panels.bld, pc).find(x => x.id === 'bld-sacrifice')!;
    expect(panelRegions(app.panels.bld, pc).some(x => x.id === 'bld-ceremony')).toBe(false); // малая — без Ceremony
    const cmds = await pyramidFrameClick(s, PROV, bld, { x: r.rect.x + 2, y: r.rect.y + 2 }); // число: внутри кнопки
    expect(cmds).toEqual([{ type: 'sacrifice', tribe: 0, province: PROV, building: bld }]);
    expect(await pyramidFrameClick(s, PROV, bld, { x: 5, y: 5 })).toEqual([]); // число: мимо панели
    const ev = await sendAndStep(s, cmds);
    expect(ev.find(e => e.type === 'sacrificeStarted')).toMatchObject({ victims: 10 });
    expect(pyramidTablesHtml(s, PROV, bld)).toContain('<td data-k="sacrificing">да</td>');
    const m0 = manaRow(s.state, 0)[0]!;
    for (let d = 0; d < 4; d++) s.stepDay(); // число: суток
    expect(manaRow(s.state, 0)[0]! - m0).toBeGreaterThan(300); // число: 350 за 80 ч (+приток пирамиды)
  });

  it('церемония: кнопка Ceremony доступна → ceremony; жрец верховный, −200 драгоценностей; кнопка пропадает', async () => {
    const s = await open('view=magic-pyramid&state=built/magic-ceremony&modules=magic=original');
    const bld = pyramidOfView(s.state, PROV)!;
    const p = prov(s), b = p.buildings.find(x => x.index === bld)!;
    expect(ceremonyButton(s.state, p, b, s.params)).toBe(1);
    expect(pyramidTablesHtml(s, PROV, bld)).toContain('<td data-k="ceremony">доступна</td>');
    const j0 = s.state.save.game.tribes[0]!.jewel;
    const ev = await sendAndStep(s, [pyramidCommand(s, 'ceremony', PROV, bld)!]);
    expect(ev.find(e => e.type === 'highPriest')).toBeTruthy();
    expect(s.state.save.game.tribes[0]!.jewel).toBe(j0 - s.params.EGY_DB_FOPAP_ARA);
    expect(ceremonyButton(s.state, p, b, s.params)).toBeNull();
    expect(pyramidCommand(s, 'x', PROV, bld)).toBeNull();
    expect(pyramidCommand(s, 'sacrifice', PROV, null)).toBeNull();
    // без кандидата — кнопка недоступна (0)
    const h = await open('view=magic-pyramid&state=built/magic-pyramid-high&modules=magic=original,economy=original');
    const ph = prov(h), bh = ph.buildings.find(x => x.index === pyramidOfView(h.state, PROV))!;
    expect(ceremonyButton(h.state, ph, bh, h.params)).toBe(0);
  });

  it('числа панелей: места магии только при настоящей магии; spellNo — выделенного одного', async () => {
    const s = await open('view=magic&state=built/magic-sun&modules=magic=original');
    expect(magicReal(s.modules)).toBe(true);
    expect(withMagicValues(STUB_VALUES, null, s.params)).toBe(STUB_VALUES);
    const v = magicPanelValues(s.params, i => (i === 7 ? 3 : undefined)); // число: человек 7 — кнопка 3
    const c = { state: s.state, province: PROV, ui: { selectedMen: [7], selectedBuilding: null } } as unknown as PanelCtx; // число: человек 7
    expect(v['man.spellNo']!(c)).toBe(3);
    expect(v['man.spellNo']!({ ...c, ui: { ...c.ui, selectedMen: [7, 8] } } as PanelCtx)).toBeNull(); // число: двое
    expect(v['bld.pyramid.ceremony']!(c)).toBeNull();
    expect(v['bld.pyramid.sacrifice']!(c)).toBeNull();
    const e = { 'info.birthsPerYear': () => 1 };
    expect(Object.keys(withMagicValues(e, s.modules, s.params, new Map()))).toEqual(['info.birthsPerYear', 'bld.pyramid.ceremony', 'bld.pyramid.sacrifice', 'bld.pyramid.ceremonyHelp', ...[0, 1, 2, 3, 4, 5].map(i => `man.spellCost.${i}`), 'man.spellNo']); // этап 16: подсказка Ceremony; этап 31: цены кнопок заклинаний
  });
});

describe('кадр: анимации заклинаний', () => {
  it('спрайт: фаза 0 не рисуется, кадр по модулю, палитра .raw, сложение; файлы', () => {
    const sp = { no: 1, phase: PHASE.wait, frame: 50, posX: 10, posY: 20 } as ActiveSpell; // число: Sun1, кадр 50 из 45
    expect(spellSprite(sp)).toBeNull();
    expect(spellSprite({ ...sp, phase: PHASE.act })).toEqual({ file: 'data/spell/sun1.sp0', frame: 5, x: 10, y: 20, pal: 'data/spell/sun1.raw', mode: 'add' });
    expect(spellSprite({ ...sp, no: 11, phase: PHASE.act })).toBeNull(); // число: Moon5 — без анимации
    expect(spellSprite({ ...sp, no: 31, phase: PHASE.act })?.file).toBe('data/spell/veres.spn'); // число: Vampire1
    const files = spellFiles();
    expect(files).toContain('data/spell/sun1.raw');
    expect(files.filter(f => f.endsWith('.raw')).every(f => !/light|stars2po|veres/.test(f))).toBe(true);
    const p = { combat: { ufos: [{ spell: 99 }] }, magic: { spells: [] } } as unknown as Parameters<typeof ufoSprites>[0]; // число: нет объекта
    expect(ufoSprites(p)).toEqual([]);
    expect(spellsTableHtml({ magic: { spells: [{ ...sp, id: 1, caster: 2, target: 0, targetX: 0, targetY: 0, animFrames: 45, inserted: true, cancelled: false, totalDamage: 0, men: [] }] } } as unknown as Parameters<typeof spellsTableHtml>[0])) // число: поля объекта
      .toContain('Sacred Fire');
  });
});

describe('страница игры: тот же код (AppSession, PLAY_MODULES)', () => {
  const FRAME = 83333; // число: кадр провинции, мкс
  async function loaded(id: string): Promise<AppSession> {
    const st = await cat.find(e => e.id === `built/${id}`)!.load(src);
    const saves = memoryStore();
    await saves.putMany([[slotPath(0), saveGame(st)]]);
    const app = await AppSession.open(src.files, PLAY_MODULES, REGISTRY, saves);
    const lb = app.lay.menu.buttons.find(b => b.id === 'load')!.rect;
    click(app, { x: lb.x + 5, y: lb.y + 5 }); await app.settled(); // число: внутри кнопки
    click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
    click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0); // число: правая кнопка — вход в провинцию 25
    expect(app.shell.screen).toBe('game');
    return app;
  }
  const sent = (app: AppSession): Command[] => app.log.flatMap(a => ('type' in a && a.type === 'command' ? [(a as { command: Command }).command] : []));
  const regionOf = (app: AppSession, child: 'men' | 'bld', id: string) => panelRegions(app.panels[child], app.panelCtx()!).find(r => r.id === id)!.rect;

  it('жрец: кнопка панели заклинаний → выбор (нажата), правая по врагу → cast; курсор spellcast', async () => {
    const app = await loaded('magic-sun');
    const p = homeProvince(app.game!.state.save), pr = menOf(p.men[0]).find(m => m.caste === 0)!, foe = menOf(p.men[1]!)[0]!; // число: каста Sun-жреца 0
    // окно — посередине между жрецом и врагом (враг с этапа 26 к этому такту уже отошёл от жреца на ~32 ряда)
    const w = mapWindow(true), view = { x: ((pr.x + foe.x) >> 1) * 32 - (w.w >> 1), y: ((pr.y + foe.y) >> 1) * 10 - (w.h >> 1) }; // число: клетка людей 32×20 → центр окна
    const pv = app.shell.prov!;
    app.shell = { ...app.shell, prov: { ...pv, view, selectedMen: [pr.index], panel: true, panels: { ...pv.panels!, side: { open: true, child: 'men' } } } };
    expect(Object.keys(app.values())).toContain('man.spellNo');
    const b = regionOf(app, 'men', 'spell-2'); // Daemon Ball
    click(app, { x: b.x + 2, y: b.y + 2 }); // число: внутри кнопки
    expect(app.spellSel.get(pr.index)).toBe(2);
    expect(app.values()['man.spellNo']!(app.panelCtx()!)).toBe(2);
    expect(panelSpellCommand({ type: 'cast', tribe: 0, province: PROV, spell: 0 }, null, [pr.index], app.spellSel)).toEqual([]);
    const b0 = regionOf(app, 'men', 'spell-0'); // Sacred Fire — по врагу
    click(app, { x: b0.x + 2, y: b0.y + 2 }); // число: внутри кнопки
    const fa = peopleOnScreen(p, view, w).find(x => x.man === foe)!.c;
    app.input({ kind: 'move', x: fa.x, y: fa.y }); app.tick(0);
    expect(app.provPointerOf(app.shell)).toBe('spellcast');
    // цель — человек под курсором (+0x40e44, рамка спрайта; этап 40, кусок Г): у клетки ног врага — враг из той же кучи
    const hov = rightClickTarget({ res: app.res, province: p, index: PROV, playerTribe: 0 }, fa, view, w, false).man!;
    expect(hov.tribe).toBe(1); // число: племя врага
    click(app, fa, 2); // число: правая кнопка
    expect(sent(app).find(c => c.type === 'cast' && c.caster !== undefined)).toEqual({ type: 'cast', tribe: 0, province: PROV, caster: pr.index, spell: 1, target: hov.index });
    expect(app.spellSel.get(pr.index)).toBe(0);
    let cast = false;
    for (let i = 0; i < 200 && !cast; i++) { app.tick(FRAME); cast = app.log.some(e => (e as { type: string }).type === 'spellCast'); } // число: предел кадров
    expect(cast).toBe(true);
    // без цели — кнопка сразу приказ
    const b1 = regionOf(app, 'men', 'spell-1');
    click(app, { x: b1.x + 2, y: b1.y + 2 }); // число: внутри кнопки
    expect(sent(app).filter(c => c.type === 'cast' && c.spell === 2)).toHaveLength(1); // число: Arms of the Father
  });

  it('пирамида: кнопка Sacrifice панели постройки → sacrifice; рабы умерли', async () => {
    const app = await loaded('magic-sacrifice');
    const p = homeProvince(app.game!.state.save), bld = p.buildings.find(b => b.pyramid)!;
    const pv = app.shell.prov!;
    app.shell = { ...app.shell, prov: { ...pv, selectedBuilding: bld.index, panel: true, panels: { ...pv.panels!, side: { open: true, child: 'bld' } } } };
    const r = regionOf(app, 'bld', 'bld-sacrifice');
    click(app, { x: r.x + 2, y: r.y + 2 }); // число: внутри кнопки
    expect(sent(app).find(c => c.type === 'sacrifice')).toEqual({ type: 'sacrifice', tribe: 0, province: PROV, building: bld.index });
    app.tick(FRAME);
    expect(app.log.some(e => (e as { type: string }).type === 'sacrificeStarted')).toBe(true);
  });
});

describe('снимки (регрессия): таблицы и кадры', () => {
  it('таблицы и кадры вида magic (бой и магия, 3 такта) и magic-pyramid', async () => {
    const frames: Record<string, string> = {};
    for (const id of PRIEST_IDS) {
      const s = await real(id, 3);
      const sel = magicSelection(s.state, PROV);
      await expect(magicTablesHtml(s, PROV, sel, new Map())).toMatchFileSnapshot(`./__snapshots__/magic-lab/${id}.html`);
      frames[id] = sha(await magicLabFrame(s, PROV, sel, new Map()));
    }
    for (const id of PYR_IDS) {
      const s = await open(`view=magic-pyramid&state=built/${id}&modules=magic=original`);
      const bld = pyramidOfView(s.state, PROV);
      await expect(pyramidTablesHtml(s, PROV, bld)).toMatchFileSnapshot(`./__snapshots__/magic-lab/${id}.html`);
      frames[id] = sha(await pyramidLabFrame(s, PROV, bld));
    }
    await expect(JSON.stringify(frames, null, 1)).toMatchFileSnapshot('./__snapshots__/magic-lab/frames.json');
  }, 300_000); // число: предел теста, мс
});

// ---------------------------------------------------------------- вид в «DOM» (как combat-lab.test.ts)

function fakeDom(prefix: 'mg' | 'py') {
  const listeners: Record<string, ((e: unknown) => void)[]> = {};
  const canvas: Record<string, unknown> = { width: 800, height: 600, getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 600 }) };
  canvas.closest = (sel: string) => (sel === 'canvas#frame' || sel === 'canvas' ? canvas : null);
  const nodes: Record<string, { innerHTML: string }> = { [`#${prefix}-side`]: { innerHTML: '' }, [`#${prefix}-frame`]: { innerHTML: '' } };
  const el = {
    innerHTML: '', addEventListener: (t: string, f: (e: unknown) => void) => { (listeners[t] ??= []).push(f); }, dispatchEvent: () => true,
    querySelector: (sel: string) => nodes[sel] ?? null,
  };
  const fire = (t: string, e: Record<string, unknown>) => { for (const f of listeners[t] ?? []) f({ preventDefault: () => undefined, ...e }); };
  const click = (data: Record<string, string>) => fire('click', { target: { closest: () => ({ dataset: data }) } });
  return { el: el as unknown as HTMLElement, side: nodes[`#${prefix}-side`]!, fire, click, canvas };
}

describe('виды в «DOM»', () => {
  it('magic: кнопки вида, кнопка заклинания, щелчки по кадру', async () => {
    const s = await open(`view=magic&state=built/magic-sun&modules=combat=original,magic=original`);
    const d = fakeDom('mg');
    const frames: string[] = [];
    const v = magicView(async (_el, fr) => { const r = await fr(); frames.push(r.status); });
    v.render(d.el, s);
    await vi.waitFor(() => expect(frames.length).toBeGreaterThan(0));
    d.click({ act: 'enter' });
    await vi.waitFor(() => expect(d.side.innerHTML).toContain('enterProvince: исполнено'));
    d.click({ act: 'selNone' });
    expect(d.side.innerHTML).toContain('выделите одного жреца');
    d.click({ act: 'selDefault' });
    expect(d.side.innerHTML).toContain('data-spell="0"');
    d.click({ spell: '1' }); // Arms of the Father — сразу
    await vi.waitFor(() => expect(d.side.innerHTML).toContain('cast: исполнено'));
    d.click({ spell: '0' }); // выбор — без приказа
    await vi.waitFor(() => expect(d.side.innerHTML).toContain('выбрано: <b>Sacred Fire</b>'));
    d.fire('click', { target: { closest: () => null } });
    d.fire('contextmenu', { target: d.canvas });
    d.fire('mousedown', { button: 1, target: d.canvas, clientX: 0, clientY: 0 }); // число: средняя кнопка — ничего
    d.fire('mousedown', { button: 2, target: d.canvas, clientX: 300, clientY: 200, shiftKey: false }); // число: правая — приказ
    await vi.waitFor(() => expect(d.side.innerHTML).toMatch(/(cast|manMove): исполнено/));
    d.fire('mousedown', { button: 0, target: d.canvas, clientX: 3, clientY: 40, shiftKey: false }); // число: левая — снять
    await vi.waitFor(() => expect(d.side.innerHTML).toContain('выделите одного жреца'));
    d.click({ act: 'leave' });
    await vi.waitFor(() => expect(d.side.innerHTML).toContain('leaveProvince'));
    d.click({ act: 'nothing' });
    await vi.waitFor(() => expect(d.side.innerHTML).toContain('нечего слать'));
  });

  it('magic-pyramid: кнопки вида и кадра', async () => {
    const s = await open('view=magic-pyramid&state=built/magic-sacrifice&modules=magic=original');
    const d = fakeDom('py');
    const frames: string[] = [];
    magicPyramidView(async (_el, fr) => { const r = await fr(); frames.push(r.status); }).render(d.el, s);
    await vi.waitFor(() => expect(frames.length).toBeGreaterThan(0));
    d.click({ act: 'ceremony' });
    await vi.waitFor(() => expect(d.side.innerHTML).toContain('the ceremony is not available'));
    d.fire('mousedown', { button: 2, target: d.canvas, clientX: 0, clientY: 0 }); // число: правая — ничего
    d.fire('mousedown', { button: 0, target: d.canvas, clientX: 5, clientY: 5 }); // число: мимо кнопок
    d.fire('click', { target: { closest: () => null } });
    d.click({ act: 'sacrifice' });
    await vi.waitFor(() => expect(d.side.innerHTML).toContain('sacrifice: исполнено'));
    expect(formatAddress({ ...s.address, cmds: s.cmds })).toContain('sacrifice');
  });
});
