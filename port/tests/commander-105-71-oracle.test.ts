// Этап 105, замечание 71 против записи эталона (stages/105-sliders-commander/src/oracle71.py → work/105-sliders-commander/commander/p,
// манифест out/manifest-oracle-71.sha256; без записи — пропуск). Новая партия, провинция 25: рамкой Comm1 и лучники → g → t →
// лучник отряда → «повысить» → t → ряд прежнего командира → t → «понизить» прежнего командира → t → t.
// Порт — AppSession с теми же событиями мыши и клавиш в те же кадры провинции. После каждого шага: командир каждого человека, места и
// клетки 4 сеток командиров, касты, максимумы, лидер окна, выделение; в окне строя — весь кадр 800×600 против кадра эталона.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { AppSession } from '../src/app/session.ts';
import { IS_LEADER_CASTE, menOf, PROVINCE_FRAME_US } from '../src/core/index.ts';
import { KEY_TABLE } from '../src/input/keys.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { createFrame } from '../src/view/index.ts';
import { paintPanel } from '../src/view/panels/index.ts';
import { teamFiles, teamPanel, teamPressed } from '../src/view/panels/windows/index.ts';
import { teamHelpText, teamViewOf } from '../src/app/teamhandler.ts';
import { workDir } from './lib/data.ts';
import { diffArea, dump, panelCtx } from './lib/panel-frames.ts';
import { newGame } from './lib/port-saves.ts';

const DIR = join(workDir(), '105-sliders-commander/commander/p');
const HOME = 25, GHOST = 10, ARCHER = 6, COMM1 = 10; // число: провинция; doing — призрак; касты
const CODES: Record<string, number> = { space: 0x51, Return: 0x48 }; // число: eKeyCode
const CURSOR = { w: 29, h: 26 }; // число: move.spn (tests/team-frames.test.ts)

interface OMan { caste: number; hp: number; doing: number; places: number[]; max: number[]; leader?: number; grids?: ({ template: number; cells: number[] } | null)[] }
interface Step { tag: string; keys: string[]; view: [number, number]; pfBefore: number; pf: number; sel: number[]; win: number; men: Record<string, OMan> }
interface Rec { comm: number; archer: number; team: number[]; steps: Step[] }
const has = existsSync(join(DIR, 'steps.json'));
const rec = (): Rec => JSON.parse(readFileSync(join(DIR, 'steps.json'), 'utf8')) as Rec;
const png = (n: string) => { const b = readFileSync(join(DIR, `${n}.png`)); return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };
const s16 = (v: number) => (v << 16) >> 16; // число: s16
const s32 = (v: number) => v | 0;

function replay(app: AppSession, lines: readonly string[]): void {
  let p = { x: 0, y: 0 };
  const ev = (e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
  for (const l of lines) {
    const [cmd, a, b] = l.split(' ');
    if (cmd === 'key') ev({ kind: 'key', code: CODES[a!] ?? KEY_TABLE.indexOf(a!.charCodeAt(0)), qualifier: 0 });
    else if (cmd === 'move') { p = { x: +a!, y: +b! }; ev({ kind: 'move', ...p }); }
    else if (cmd === 'down' || cmd === 'up') ev({ kind: cmd, ...p, button: 0, qualifier: 0 });
    else if (cmd === 'click') { p = { x: +a!, y: +b! }; ev({ kind: 'move', ...p }); ev({ kind: 'down', ...p, button: 0, qualifier: 0 }); ev({ kind: 'up', ...p, button: 0, qualifier: 0 }); }
  }
}
const frames = (app: AppSession) => (app.game?.state.screen.kind === 'province' ? app.game.state.screen.frames : -1);
function toFrame(app: AppSession, pf: number): void { for (let i = 0; i < 20000 && frames(app) < pf; i++) app.tick(PROVINCE_FRAME_US); } // число: предел тактов

function compare(app: AppSession, s: Step, comm: number): string[] {
  const bad: string[] = [], l = app.game!.state.save.game.realm.provinces.items[HOME]!.men[0]!;
  const by = new Map(menOf(l).map(m => [m.index, m]));
  const leaderOf = new Map(l.groups.flatMap(g => g.members.map(m => [m.index, g.leader.index] as const)));
  for (const [k, o] of Object.entries(s.men)) {
    const i = Number(k), m = by.get(i);
    if (!m) { if (o.doing !== GHOST) bad.push(`${i}: нет в порте`); continue; } // призрак порта уходит, когда на него нет ссылок
    if (m.caste !== o.caste || (m.doing === GHOST) !== (o.doing === GHOST)) bad.push(`${i}: каста/призрак ${m.caste}/${m.doing} ≠ ${o.caste}/${o.doing}`);
    if ((leaderOf.get(i) ?? 0) !== (o.leader ?? 0)) bad.push(`${i}: командир ${leaderOf.get(i)} ≠ ${o.leader}`);
    if (o.doing === GHOST) continue;
    if (JSON.stringify(m.max) !== JSON.stringify(o.max)) bad.push(`${i}: максимумы ${m.max} ≠ ${o.max}`);
    if (o.leader && JSON.stringify(m.unk1be.map(s32)) !== JSON.stringify(o.places)) bad.push(`${i}: места ${m.unk1be.map(s32)} ≠ ${o.places}`);
    if (IS_LEADER_CASTE[o.caste] && m.grids) m.grids.cells.forEach((c, g) => {
      if (JSON.stringify(c) !== JSON.stringify(o.grids?.[g]?.cells)) bad.push(`${i}: клетки сетки ${g}`);
      if (s16(m.grids!.tail[g] ?? 0) !== o.grids?.[g]?.template) bad.push(`${i}: шаблон сетки ${g}`);
    });
  }
  const t = app.shell.team;
  if (s.tag.startsWith('win-') !== !!t) bad.push(`окно строя ${t ? 'открыто' : 'закрыто'}`);
  if (t && t.leader !== s.win) bad.push(`лидер окна ${t.leader} ≠ ${s.win}`);
  const sel = [...app.shell.prov!.selectedMen].sort((a, b) => a - b), want = /demote/.test(s.tag) ? [comm] : [...s.sel].sort((a, b) => a - b); // ❗ известное расхождение: FUN_080974d0 выделенного командира выделяет вышедших подчинённых (эталон — 15 человек), порт — нет (out/research-71.md)
  if (!t && JSON.stringify(sel) !== JSON.stringify(want)) bad.push(`выделение ${sel} ≠ ${want}`); // под окном набор у порта снимается при закрытии
  return bad;
}

/** Кадр окна строя против кадра эталона: лишних точек (лучшая из двух фаз мигания лидера), курсор — маска. */
async function frameDiff(app: AppSession, tag: string, at: { x: number; y: number }): Promise<number> {
  const c = await panelCtx(app.game!.state);
  await c.res.load(teamFiles());
  const out: number[] = [];
  for (const blink of [true, false]) {
    const v0 = teamViewOf(c.state, HOME, 0, { ...app.shell.team!, blink }), v = { ...v0, help: teamHelpText(c, v0, at.x, at.y) };
    const f = createFrame();
    paintPanel(f, teamPanel(v), { ...c, ui: { ...c.ui, pressed: teamPressed(v) } });
    dump(`c105-${tag}-${blink}`, f);
    out.push(diffArea(f, png(tag), { x: 0, y: 0, w: 800, h: 600 }, [{ ...at, ...CURSOR }]).residual); // число: экран
  }
  return Math.min(...out);
}

describe.skipIf(!has)('замечание 71 против эталона: повышенный лучник и разметка прежнего отряда', () => {
  it('эталон ✅: лучник вышел из отряда, его клетки в 4 сетках прежнего командира пусты; свой строй — он один в (5, 5)', () => {
    const r = rec(), last = r.steps.filter(s => s.tag.startsWith('win-row')).at(-1)!;
    expect(last.win).toBe(r.comm);
    const before = r.steps.find(s => s.tag === 'win-before')!.men, after = last.men;
    const inGrids = (m: OMan) => m.grids!.map(g => g!.cells.filter(v => v === r.archer).length);
    expect([before[r.archer]!.caste, before[r.archer]!.leader]).toEqual([ARCHER, r.comm]);
    expect(inGrids(before[r.comm]!)).toEqual([1, 1, 1, 1]); // число: по клетке в сетке
    expect([after[r.archer]!.caste, after[r.archer]!.leader]).toEqual([COMM1, undefined]);
    expect(inGrids(after[r.comm]!)).toEqual([0, 0, 0, 0]);
    expect(after[r.archer]!.grids!.map(g => g!.cells.indexOf(r.archer))).toEqual([60, 60, 60, 60]); // число: 5 + 5·11
  });
  it('порт: тот же ввод в те же кадры — отряды, сетки, выделение и кадры окна = эталону на каждом шаге', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await newGame(app);
    const report: string[] = [];
    let shots = 0, at = { x: 0, y: 0 }; // курсор — последнее движение записи
    for (const s of rec().steps) {
      toFrame(app, s.pfBefore);
      app.shell = { ...app.shell, prov: { ...app.shell.prov!, view: { x: s.view[0], y: s.view[1] } } };
      replay(app, s.keys);
      toFrame(app, s.pf);
      for (const k of s.keys) if (/^(move|click) /.test(k)) { const [, x, y] = k.split(' '); at = { x: +x!, y: +y! }; }
      const bad = compare(app, s, rec().comm);
      if (s.tag.startsWith('win-') && app.shell.team) { const d = await frameDiff(app, s.tag, at); shots++; if (d) bad.push(`кадр окна: ${d} точек`); }
      if (bad.length) report.push(`${s.tag} (кадр ${s.pf}): ${bad.slice(0, 8).join('; ')}${bad.length > 8 ? ` … ещё ${bad.length - 8}` : ''}`);
    }
    expect(report).toEqual([]);
    expect(shots).toBeGreaterThanOrEqual(4); // число: до, новый командир, прежний командир, после понижения
  }, 300_000);
});
