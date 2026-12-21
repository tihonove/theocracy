// Этап 85, замечание 56: вид лаборатории `charpanel` (src/app/charpanel-lab.ts) и состояния каталога built/fb85-* (states/built/
// feedback-85.ts) — открываются адресом лаборатории, кадр считается в node. Снимки — регрессия картинки (sha256 кадра по случаю);
// по каждому случаю ещё и смысл: открыто ли окно, чьё, что в нём по составу (charPanelData). Кадры — work/85-char-info/lab/*.png
// (для глаз; не в git).
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { encodePng } from '@loaders/node/png.ts';
import { buildCatalog, type StateSource } from '../src/lab/catalog.ts';
import { parseAddress } from '../src/lab/address.ts';
import { openSession } from '../src/lab/session.ts';
import { findView } from '../src/lab/views.ts';
import { readOracleDescs, workFileStatus } from '../src/lab/node/work-plugin.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { charPanelLabFrame, charPanelLabOpts } from '../src/app/charpanel-lab.ts';
import { frameToRgba, type Frame } from '../src/view/index.ts';
import { charPanelData, charPanelMan, CHARPANEL_RECT, itemDescKey } from '../src/view/panels/index.ts';
import { BUILT_STATES } from '../states/built/index.ts';
import { FB85_COMMANDER, FB85_SLAVE, FB85_STATES } from '../states/built/feedback-85.ts';
import { workDir } from './lib/data.ts';

const files = diskFiles();
const src: StateSource = {
  files, async work(f) { const { status, path } = workFileStatus(f); return status === 'ok' ? new Uint8Array(readFileSync(path)) : null; }, human: () => null,
};
const cat = buildCatalog(readOracleDescs());
const OUT = join(workDir(), '85-char-info/lab');
const sha = (f: Frame) => createHash('sha256').update(f.px).digest('hex');

interface Case { state: string; addr?: string; open: boolean; caste?: number; soldier?: boolean; big?: RegExp; desc?: string; slots?: string[];
  /** hover=: какое описание в окне — текст предмета (DESC_MI_*) или null — описание человека (кадр = без hover). */
  hover?: string | null; note: string }
const CASES: Case[] = [
  { state: 'fb85-commander', open: true, caste: 10, soldier: true, big: /szazad1/, desc: 'mandesc_commander', slots: ['mi_default/alfa', 'mi_default/alfa'], note: 'командир — A06' }, // число: каста Comm1
  { state: 'fb85-swordsman', open: true, caste: 26, soldier: true, big: /kardos/, desc: 'mandesc_swordsman', note: 'мечник — C4' }, // число: каста Swordsman
  { state: 'fb85-slave', open: true, caste: 25, soldier: false, big: /slave/, desc: 'mandesc_slave', note: 'раб: только HP — C1' }, // число: каста Slave
  { state: 'fb85-lama', open: true, caste: 28, soldier: false, big: /lama/, desc: 'mandesc_lama', note: 'лама — C5' }, // число: каста Lama
  { state: 'fb85-farmer', open: true, caste: 15, soldier: false, big: /farmer/, desc: 'mandesc_farmer', note: 'крестьянин — C2' }, // число: каста Farmer
  { state: 'fb85-priest', open: true, caste: 0, soldier: true, big: /\/pap4/, desc: 'mandesc_sunpriest', note: 'жрец солнца — C3' },
  { state: 'fb85-highpriest', open: true, caste: 22, soldier: true, big: /fopap3/, desc: 'mandesc_starspriest', note: 'верховный жрец звёзд' }, // число: каста JudasPriest3
  { state: 'fb85-wounded', open: true, caste: 26, soldier: true, note: 'раненый мечник с опытом' }, // число: каста Swordsman
  { state: 'fb85-hero-noid', open: true, caste: 34, soldier: true, big: /hero\/hero5/, desc: 'mandesc_hero_spearman', note: 'герой без heroId' }, // число: каста Spearman_Hero
  { state: 'fb85-hero7-items', open: true, caste: 33, soldier: true, big: /hero\/hero7/, desc: 'mandesc_hero7', slots: ['large/maso/copy', 'large/shii/copy'], note: 'герой 7 с предметами — K02' }, // число: каста Swordsman_Hero
  { state: 'fb85-hero7-spear', open: true, caste: 33, slots: ['large/spel/alfa', 'mi_default/alfa'], note: 'герой 7 с копьём — H2' }, // число: каста Swordsman_Hero
  { state: 'fb85-hero7-half', open: true, caste: 33, slots: ['large/maso/copy', 'large/shii/alfa'], note: 'маска надета, щит снят' }, // число: каста Swordsman_Hero
  { state: 'fb85-hero7-maskoff', open: true, caste: 33, slots: ['large/maso/alfa', 'large/shii/copy'], note: 'маска снята — K07/K09 (Defense 56)' }, // число: каста Swordsman_Hero
  { state: 'fb85-hero2-masks', open: true, caste: 34, big: /hero\/hero2/, desc: 'mandesc_hero2', slots: ['large/maso/copy', 'large/masp/alfa'], note: 'герой 2, две маски — K15' }, // число: каста Spearman_Hero
  { state: 'fb85-hero7-items', addr: 'hover=0', open: true, caste: 33, hover: 'DESC_MI_MDL', note: 'навели на маску — K03' }, // число: каста Swordsman_Hero
  { state: 'fb85-hero7-items', addr: 'hover=1', open: true, caste: 33, hover: 'DESC_MI_SI', note: 'навели на щит — K05' }, // число: каста Swordsman_Hero
  { state: 'fb85-hero2-masks', addr: 'hover=1', open: true, caste: 34, hover: 'DESC_MI_MP', note: 'навели на вторую маску — K16' }, // число: каста Spearman_Hero
  { state: 'fb85-commander', addr: 'hover=0', open: true, caste: 10, hover: null, note: 'пустой слот — описание человека (Notify: itemCount = 0)' }, // число: каста Comm1
  { state: 'fb85-group', open: false, note: 'двое выделены — окна нет' },
  { state: 'fb85-commander', addr: 'win=0', open: false, caste: 10, note: 'окна нет — панель одного с портретом' }, // число: каста Comm1
  { state: 'fb85-commander', addr: 'down=1', open: false, caste: 10, note: 'портрет нажат (bg/0b.raw) — A04' }, // число: каста Comm1
  { state: 'fb85-commander', addr: 'fw=1280', open: true, caste: 10, note: 'веб-режим: широкий кадр 1280, окно по центру' }, // число: каста Comm1
  { state: 'fb85-hero7-items', addr: 'fw=1440', open: true, caste: 33, note: 'веб-режим 1440: окно героя по центру' }, // число: каста Swordsman_Hero
  { state: 'fb85-hero7-items', addr: 'fw=1280&hover=0', open: true, caste: 33, hover: 'DESC_MI_MDL', note: 'веб-режим 1280: навели на маску' }, // число: каста Swordsman_Hero
];
const slotKey = (s: { img: string; mode: string }) => `${s.img.replace(/^data\/mitem\//, '').replace(/\.raw$/, '')}/${s.mode}`;

describe('вид charpanel и состояния этапа 85 (замечание 56)', () => {
  it('состояния в каталоге (≥ 10), с пометками; вид в реестре; адрес', () => {
    expect(FB85_STATES.length).toBeGreaterThanOrEqual(10);
    for (const b of FB85_STATES) { expect(BUILT_STATES).toContain(b); expect(b.description).toMatch(/📖|✅|❓/); }
    expect(findView('charpanel')).toBeDefined();
    expect(charPanelLabOpts(new URLSearchParams('man=5&fw=1280&selmen=f8'))).toMatchObject({ man: 5, fw: 1280, selmen: 'f8' });
    expect(charPanelLabOpts(new URLSearchParams('down=1'))).toMatchObject({ down: true, win: false });
    expect(charPanelLabOpts(new URLSearchParams('fw=300'))).not.toHaveProperty('fw');
    expect([charPanelLabOpts(new URLSearchParams('hover=1')).hover, charPanelLabOpts(new URLSearchParams('hover=2')).hover]).toEqual([1, undefined]);
  });

  for (const c of CASES) {
    it(`${c.state} ${c.addr ?? ''}: ${c.note}`, async () => {
      const addr = `panel=1&selmen=f8${c.addr ? `&${c.addr}` : ''}`;
      const s = await openSession(cat, src, parseAddress(`view=charpanel&state=built/${c.state}&${addr}`));
      const r = await charPanelLabFrame(files, s.state, charPanelLabOpts(new URLSearchParams(addr)));
      expect(r.run.open, r.status).toBe(c.open);
      const m = r.run.man !== null ? charPanelMan(r.run.ctx, r.run.man) : null;
      if (c.caste !== undefined) expect(m?.caste, r.status).toBe(c.caste);
      if (m) {
        const d = charPanelData(m);
        if (c.soldier !== undefined) expect(d.soldier).toBe(c.soldier);
        if (c.big) expect(d.big).toMatch(c.big);
        if (c.desc) expect(d.desc).toBe(c.desc);
        if (c.slots) expect(d.slots.map(slotKey)).toEqual(c.slots);
        if (c.open) for (const f of [d.big, ...d.slots.map(x => x.img)]) expect(r.run.ctx.res.has(f!), f!).toBe(true);
      }
      if (c.hover !== undefined) { // наведение: описание — текст предмета (кадр отличается от окна без hover) или человека (кадр тот же)
        const base = c.addr!.replace(/&?hover=\d/, ''), plain = await charPanelLabFrame(files, s.state, charPanelLabOpts(new URLSearchParams(`panel=1&selmen=f8${base ? `&${base}` : ''}`)));
        expect(sha(r.f) === sha(plain.f), c.note).toBe(c.hover === null);
        if (c.hover) expect(r.run.ctx.res.str(c.hover).length, c.hover).toBeGreaterThan(10); // число: строка есть в english.sdb
        if (c.hover) expect(itemDescKey(m!.items[Number(/hover=(\d)/.exec(c.addr!)![1])]!.type)).toBe(c.hover);
      }
      if (c.addr?.startsWith('fw=')) { // веб-режим: окно — в середине 800 широкого кадра (сдвиг (fw − 800) / 2)
        const fw = Number(/fw=(\d+)/.exec(c.addr)![1]), cx = (fw - 800) / 2, q = frameToRgba(r.f), R = CHARPANEL_RECT; // число: ширина кадра оригинала
        const at = (x: number, y: number) => { const i = (y * fw + x) * 4; return [q[i], q[i + 1], q[i + 2]].join(','); };
        const s800 = await charPanelLabFrame(files, s.state, charPanelLabOpts(new URLSearchParams(`panel=1&selmen=f8${c.addr.replace(/fw=\d+/, '')}`)));
        const q8 = frameToRgba(s800.f), at8 = (x: number, y: number) => { const i = (y * 800 + x) * 4; return [q8[i], q8[i + 1], q8[i + 2]].join(','); }; // число: ширина кадра оригинала
        for (const [dx, dy] of [[100, 400], [300, 260], [250, 470]]) expect(at(R.x + dx + cx, R.y + dy), `${dx},${dy}`).toBe(at8(R.x + dx, R.y + dy)); // число: точки внутри окна (фон, числа, Close)
      }
      mkdirSync(OUT, { recursive: true });
      writeFileSync(join(OUT, `${c.state}${c.addr ? `_${c.addr.replace(/[^\w]+/g, '_')}` : ''}.png`), encodePng({ width: r.f.width, height: r.f.height, rgba: new Uint8Array(frameToRgba(r.f).buffer) }));
      expect(`${r.f.width}×${r.f.height} ${sha(r.f)}`).toMatchSnapshot();
    }, 120_000);
  }

  it('man= — явный человек (раб), даже если выделен командир', async () => {
    const s = await openSession(cat, src, parseAddress(`view=charpanel&state=built/fb85-commander&selmen=f8&man=${FB85_SLAVE}`));
    const r = await charPanelLabFrame(files, s.state, charPanelLabOpts(new URLSearchParams(`selmen=f8&man=${FB85_SLAVE}`)));
    expect([r.run.open, r.run.man, r.run.ctx.ui.selectedMen]).toEqual([true, FB85_SLAVE, [FB85_COMMANDER]]);
  }, 120_000);
});
