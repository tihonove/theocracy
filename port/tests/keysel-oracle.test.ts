// Этап 31, кусок Г1 (критерий 9): выбор по касте клавишами против эталона (stages/31-ui-tails-2/src/keysel_oracle.py →
// work/31-ui-tails-2/keysel, манифест out/manifest-keysel.sha256). Новая партия Prophecy, провинция 25, пробел — боковая панель.
// 1) Память: после каждого шага (Alt / Shift+Alt + буква) — ячейки набора SelectedMen племени 0 (tPtrSet cProvince +0x40de4,
//    с дырами), люди с флагом 0x80 (+0xf8), число выделенных — против оболочки порта после тех же клавиш (AppSession).
// 2) Кадры: боковая панель (640, 30, 160×546) — панель людей с выделенными — 100 %; нижняя полоса с warning_nomantype —
//    100 % при одном из +0x84 между метками памяти до и после снимка (сообщения полосы — из памяти).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { AppSession } from '../src/app/session.ts';
import { WARNING_NOMANTYPE } from '../src/app/keysel.ts';
import { msgBarEmpty, msgBarPost, paintMsgBar, type MsgBar } from '../src/app/msgbar.ts';
import { loadGame } from '../src/core/index.ts';
import { KEY_TABLE } from '../src/input/keys.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { msgBarFiles } from '../src/view/province/index.ts';
import { msgBarLabFrame } from '../src/app/msgbar-lab.ts';
import { gameFile, workDir } from './lib/data.ts';
import { diffArea, dump, panelCtx, SIDE_AREA, sideFrame } from './lib/panel-frames.ts';
import { key, newGame } from './lib/port-saves.ts';

const DIR = join(workDir(), '31-ui-tails-2/keysel');
const RECREATE = 'ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock python3 -I stages/31-ui-tails-2/src/keysel_oracle.py shoot';
const BAR = { x: 0, y: 0x240, w: 800, h: 24 }; // число: cVOProvMsgBar (0, 0x240), fopanel3.raw
const SHIFT = 1, ALT = 2; // число: биты квалификатора
const SPACE = 0x51; // число: eKeyCode пробела — боковая панель
const TUTOR_KEYS = ['provmsg_1', 'provmsg_2', 'provmsg_3', 'provmsg_4', 'provmsg_5', 'provmsg_6'];
interface Mark { pf: number; same?: number; cur?: number; msgs?: { text: string }[] }
interface Step { tag: string; keys: string[]; count: number; slots: (number | null)[]; flagged: number[]; png: string | null; after: Mark; afterShot: Mark }
const steps = (): Step[] => (existsSync(join(DIR, 'steps.json')) ? JSON.parse(readFileSync(join(DIR, 'steps.json'), 'utf8')) as Step[] : []);
const png = (p: string) => { const b = readFileSync(p); return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };
const trim = (s: readonly (number | null)[]) => { const a = [...s]; while (a.length && a.at(-1) === null) a.pop(); return a; };
/** Строки сценария → (буква, квалификатор). */
function keyOf(lines: string[]): { code: number; qualifier: number } {
  const ch = lines.find(l => /^key \w$/.test(l))!.slice(4);
  return { code: KEY_TABLE.indexOf(ch.charCodeAt(0)), qualifier: ALT | (lines.includes('keydown Shift_L') ? SHIFT : 0) };
}

describe('выбор по касте клавишами: набор SelectedMen эталона', () => {
  const all = steps();
  it.runIf(all.length > 0)('после каждого шага ячейки набора, флаг 0x80 и число = оболочке порта; warning_nomantype — когда никого', async () => {
    expect(all.length).toBeGreaterThanOrEqual(10); // число: шагов keysel_oracle.py
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await newGame(app);
    if (!app.shell.prov!.panel) key(app, SPACE);
    const out: string[] = [];
    for (const s of all) {
      const k = keyOf(s.keys), n = app.msgBar.msgs.length;
      key(app, k.code, k.qualifier);
      const sel = app.shell.prov!;
      const slots = trim(sel.selSlots ?? sel.selectedMen);
      expect(slots, s.tag).toEqual(trim(s.slots));
      expect([...sel.selectedMen].sort((a, b) => a - b), s.tag).toEqual([...s.flagged].sort((a, b) => a - b));
      expect(sel.selectedMen.length, s.tag).toBe(s.count);
      const warned = app.msgBar.msgs.slice(n).some(m => m.key === WARNING_NOMANTYPE);
      expect(warned, `${s.tag}: предупреждение`).toBe(s.count === 0);
      out.push(`${s.tag}: ${s.count}`);
    }
    console.log(out.join(', '));
  }, 120_000);
  it('кадры есть', () => { if (!all.length) console.warn(`нет записи ${DIR} — снять: ${RECREATE}`); });
});

describe('выбор по касте клавишами: кадры эталона', () => {
  const all = steps().filter(s => s.png);
  const state = () => loadGame(gameFile('data/campaign/init.dat'));
  it.runIf(all.length > 0)('боковая панель людей 100 % (оболочка порта после тех же клавиш — с историей ползунка блока значков)', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await newGame(app);
    if (!app.shell.prov!.panel) key(app, SPACE);
    const bad: string[] = [];
    for (const s of steps()) {
      const k = keyOf(s.keys);
      key(app, k.code, k.qualifier);
      app.tick(83_334); // число: кадр провинции — этап 50 (п. 12): выделение — трубой, показ (панель, указатель) — с кадра
      if (!s.png) continue;
      const f = await sideFrame(app.panelCtx()!, { open: true, child: 'men' });
      const d = diffArea(f, png(join(DIR, s.png)), SIDE_AREA);
      if (d.residual) { dump(`keysel-${s.tag}`, f); bad.push(`${s.tag}: ${d.residual} ${JSON.stringify(d.box)}`); }
    }
    expect(bad).toEqual([]);
  }, 120_000);
  for (const s of all) {
    const msgs = s.after.msgs ?? [];
    if (!msgs.some(m => m.text === 'You do not have this type of man')) continue;
    it(`${s.tag}: нижняя полоса с warning_nomantype 100 %`, async () => {
      const c = await panelCtx(state());
      await c.res.load(msgBarFiles());
      const keys = msgs.map(m => [WARNING_NOMANTYPE, ...TUTOR_KEYS].find(k => c.res.str(k) === m.text));
      expect(keys.every(Boolean), JSON.stringify(msgs)).toBe(true);
      const ref = png(join(DIR, s.png!));
      const base = await msgBarLabFrame(diskFiles(), state(), {}, msgBarEmpty()), f = await msgBarLabFrame(diskFiles(), state(), {}, msgBarEmpty());
      const lo = Math.min(s.after.same ?? 0, s.afterShot.same ?? 0), hi = Math.max(s.after.same ?? 0, s.afterShot.same ?? 0);
      let hit: number | null = null;
      for (let k = lo; k <= hi && hit === null; k++) {
        let bar: MsgBar = msgBarEmpty();
        for (const key of keys) bar = msgBarPost(bar, key!);
        const cur = s.after.cur ?? bar.msgs.length - 1;
        bar = { ...bar, current: cur, last: bar.msgs[cur]!.id, same: k };
        f.px.set(base.px);
        paintMsgBar(f, c.res, bar);
        if (diffArea(f, ref, BAR).residual === 0) hit = k;
      }
      if (hit === null) dump(`keysel-${s.tag}-bar`, f);
      expect(hit, `полоса 100 % при +0x84 ∈ [${lo}, ${hi}]`).not.toBeNull();
    }, 60_000);
  }
});
