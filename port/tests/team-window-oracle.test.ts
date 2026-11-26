// Этап 32, кусок Б (критерии 3, 9): действия окна построений мышью против памяти эталона
// (stages/32-teamhandler/src/teamhelp_oracle.py → work/32-teamhandler/teamhelp/actions.json, манифест
// stages/32-teamhandler/out/manifest-teamhelp.sha256). Новая партия Prophecy, провинция 25; до действий — окна сеток полосы
// (t без выделения, Escape; Alt+h, t, Escape). Шаги: t без выделения; перетаскивание «одинокого» на героя ×3 (0x2b); выбор
// героя; шаблон 3 (0x2e); строй 2 (+0x1bc); Shift + строй 3 (0x30, +0x1bc); шаблон 1; перенос героя и бойца в сетке (0x2d);
// боец → cVOLClub (0x2c); выбор командира, cVOLClub (лидера нет), герой, Exit (0x33), пауза (строй в деле).
// Порт — оболочка AppSession с теми же событиями мыши и клавиш; кадры провинции догоняют кадр эталона каждой записи.
// После шага: командир каждого человека, сетка/поворот/formationLeading, места в 4 сетках у героя и его отряда, клетки и
// шаблоны сеток героя; лидер окна и кого тащат (DAT_0864684e / DAT_0864684c); после Exit — выделение; после паузы — клетки
// людей отряда (строй в деле, доля как у куска А).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession } from '../src/app/session.ts';
import { IS_LEADER_CASTE, PROVINCE_FRAME_US, menOf, type Man, type Province } from '../src/core/index.ts';
import { KEY_TABLE } from '../src/input/keys.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { workDir } from './lib/data.ts';
import { newGame } from './lib/port-saves.ts';

const DIR = join(workDir(), '32-teamhandler/teamhelp');
const RECREATE = 'ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock python3 -I stages/32-teamhandler/src/teamhelp_oracle.py shoot';
const SHIFT = 1, ALT = 2, CTRL = 4; // число: биты квалификатора
const ESC = 1, SPACE = 0x51; // число: eKeyCode
const HERO = 768; // число: герой №768
const CELLS_SHARE = 0.85; // число: доля клеток строя в деле (как кусок А, tests/team-oracle.test.ts)
interface OMan { caste: number; hp: number; doing: number; x: number; y: number; grid: number; orient: number; places: number[];
  leader?: number; formationLeading?: number; grids?: ({ template: number; cells: number[] } | null)[] }
interface Step { tag: string; keys: string[]; pf: number; slots?: (number | null)[]; men?: Record<string, OMan>; win?: { leader: number; drag: number } }
const steps = (): Step[] => (existsSync(join(DIR, 'actions.json')) ? JSON.parse(readFileSync(join(DIR, 'actions.json'), 'utf8')) as Step[] : []);
const MOD: Record<string, number> = { Shift_L: SHIFT, Alt_L: ALT, Control_L: CTRL };
const codeOf = (k: string): number => (k === 'space' ? SPACE : k === 'Escape' ? ESC : KEY_TABLE.indexOf(k.charCodeAt(0)));
const s16 = (v: number) => (v << 16) >> 16; // число: s16
const s32 = (v: number) => v | 0;

/** Строки ввода эталона → события оболочки. */
function replay(app: AppSession, lines: readonly string[]): void {
  let q = 0, p = { x: 0, y: 0 };
  const ev = (e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
  for (const l of lines) {
    const [cmd, a, b] = l.split(' ');
    if (cmd === 'keydown' && MOD[a]) q |= MOD[a];
    else if (cmd === 'keyup' && MOD[a]) q &= ~MOD[a];
    else if (cmd === 'key') ev({ kind: 'key', code: codeOf(a), qualifier: q });
    else if (cmd === 'move') { p = { x: +a, y: +b }; ev({ kind: 'move', ...p }); }
    else if (cmd === 'down') ev({ kind: 'down', ...p, button: 0, qualifier: q });
    else if (cmd === 'up') ev({ kind: 'up', ...p, button: 0, qualifier: q });
    else if (cmd === 'click') { p = { x: +a, y: +b }; ev({ kind: 'move', ...p }); ev({ kind: 'down', ...p, button: 0, qualifier: q }); ev({ kind: 'up', ...p, button: 0, qualifier: q }); }
  }
}
const frames = (app: AppSession) => (app.game?.state.screen.kind === 'province' ? app.game.state.screen.frames : -1);
function toFrame(app: AppSession, pf: number): void { for (let i = 0; i < 20000 && frames(app) < pf; i++) app.tick(PROVINCE_FRAME_US); } // число: предел тактов
const prov = (app: AppSession): Province => app.game!.state.save.game.realm.provinces.items[25]!; // число: провинция 25

function compare(app: AppSession, s: Step, cells: { total: number; off: string[] }): string[] {
  const bad: string[] = [];
  const p = prov(app), by = new Map<number, Man>(menOf(p.men[0]!).map(m => [m.index, m]));
  const leaderOf = new Map<number, number>();
  for (const g of p.men[0]!.groups) for (const m of g.members) leaderOf.set(m.index, g.leader.index);
  const team = new Set<number>([HERO]);
  for (const [i, o] of Object.entries(s.men ?? {})) if (o.leader === HERO) team.add(+i);
  for (const [i, o] of Object.entries(s.men ?? {})) {
    const m = by.get(+i);
    if (!m) { if (o.doing !== 10 && o.hp > 0) bad.push(`${i}: нет в порте`); continue; } // число: doing 10 — призрак
    if (!IS_LEADER_CASTE[o.caste] && (leaderOf.get(+i) ?? null) !== (o.leader ?? null)) bad.push(`${i}: командир ${leaderOf.get(+i)} ≠ ${o.leader}`);
    if (!team.has(+i)) continue;
    if (m.unk1bc !== o.grid || m.unk1bd !== o.orient) bad.push(`${i}: сетка/поворот ${m.unk1bc}/${m.unk1bd} ≠ ${o.grid}/${o.orient}`);
    const pl = m.unk1be.map(s32);
    if (JSON.stringify(pl) !== JSON.stringify(o.places)) bad.push(`${i}: места ${JSON.stringify(pl)} ≠ ${JSON.stringify(o.places)}`);
    if (o.formationLeading !== undefined && (m.formationLeading ?? 0) !== o.formationLeading) bad.push(`${i}: formationLeading ${m.formationLeading} ≠ ${o.formationLeading}`);
    if (o.grids) o.grids.forEach((g, k) => {
      const pg = m.grids;
      if (!g || !pg) { if (!!g !== !!pg) bad.push(`${i}: сетка ${k} — ${g ? 'нет в порте' : 'только в порте'}`); return; }
      if (s16(pg.tail[k] ?? 0) !== g.template) bad.push(`${i}: шаблон сетки ${k} ${s16(pg.tail[k] ?? 0)} ≠ ${g.template}`);
      if (JSON.stringify(pg.cells[k]) !== JSON.stringify(g.cells)) bad.push(`${i}: клетки сетки ${k}`);
    });
    if (s.tag === 'settled' && o.leader === HERO) { cells.total++; if (m.x !== o.x || m.y !== o.y) cells.off.push(`${i}: (${m.x}, ${m.y}) ≠ (${o.x}, ${o.y})`); }
  }
  const t = app.shell.team;
  if (s.win && t && s.tag !== 'exit' && s.tag !== 'settled') {
    if (t.leader !== s.win.leader) bad.push(`лидер окна ${t.leader} ≠ ${s.win.leader}`);
    if (t.drag !== s.win.drag) bad.push(`тащат ${t.drag} ≠ ${s.win.drag}`);
  }
  if (s.tag === 'exit') {
    if (t) bad.push('окно не закрыто');
    const sel = [...(app.shell.prov!.selSlots ?? app.shell.prov!.selectedMen)].filter(x => x !== null);
    const want = (s.slots ?? []).filter(x => x !== null);
    if (JSON.stringify(sel) !== JSON.stringify(want)) bad.push(`выделение ${JSON.stringify(sel)} ≠ ${JSON.stringify(want)}`);
  }
  return bad;
}

describe('окно построений: действия мышью — память эталона = порту', () => {
  const all = steps();
  it('запись есть', () => { if (!all.length) console.warn(`нет записи ${DIR}/actions.json — снять: ${RECREATE}`); });
  it.runIf(all.length > 0)('после каждого шага: отряды, места, сетки героя, лидер окна; после Exit — выделение; строй в деле', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await newGame(app);
    // окна сеток полосы: t без выделения, Escape; Alt+h, t, Escape (teamhelp_oracle.py scan)
    replay(app, ['key t', 'key Escape', 'keydown Alt_L', 'key h', 'keyup Alt_L', 'key t', 'key Escape']);
    const report: string[] = [];
    let ok = 0;
    for (const s of all) {
      replay(app, s.keys);
      toFrame(app, s.pf);
      const cells = { total: 0, off: [] as string[] };
      const bad = compare(app, s, cells);
      if (bad.length) report.push(`${s.tag} (pf ${s.pf}, порт ${frames(app)}): ${bad.slice(0, 8).join('; ')}${bad.length > 8 ? ` … ещё ${bad.length - 8}` : ''}`);
      else ok++;
      if (cells.total) {
        console.log(`${s.tag}: клетки отряда — ${cells.total - cells.off.length} из ${cells.total}; иначе: ${cells.off.join('; ')}`);
        if (cells.total - cells.off.length < CELLS_SHARE * cells.total) report.push(`${s.tag}: клеток совпало ${cells.total - cells.off.length} из ${cells.total}`);
      }
    }
    console.log(`шагов совпало: ${ok} из ${all.length}; ${all.map(s => s.tag).join(', ')}`);
    expect(report).toEqual([]);
  }, 900_000);
});
