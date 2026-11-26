// Этап 32, кусок А: группы клавишами и строй против эталона (stages/32-teamhandler/src/team_oracle.py → work/32-teamhandler/team,
// манифест stages/32-teamhandler/out/manifest-team.sha256). Новая партия Prophecy, провинция 25, пробел — боковая панель.
// Порт: оболочка AppSession (тот же код, что на странице) получает те же клавиши и щелчки; перед шагом кадры провинции
// догоняют кадр эталона прошлой записи, после — кадр этой. После каждого шага сверяются с памятью эталона:
//   1) выделение — ячейки SelectedMen племени 0 (порядок ячеек, с дырами);
//   2) наборы cManSet (cProvince +0x400fc) и биты +0xfa у людей племени 0;
//   3) отряды: командир подчинённого (+0xc), активная сетка (+0x1bc), поворот (+0x1bd), formationLeading (+0x20c), места
//      в 4 сетках (+0x1be) у членов отрядов, клетки и шаблон сеток (+0x1e8);
//   4) после паузы «settled» — клетки людей отряда (строй в деле: стоят на местах строя, как в эталоне).
// Сохранение team.tsg (снято после строя): .tsg читается и пишется без потерь; после входа в провинцию — наборы заново из
// битов +0xfa (Man_PlaceOnMap) = эталону (шаг reentered).
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { parseManifest } from '../src/platform/files.ts';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession, slotPath } from '../src/app/session.ts';
import { memoryStore } from '../src/platform/store.ts';
import { selCompact } from '../src/app/selection.ts';
import { IS_LEADER_CASTE, PROVINCE_FRAME_US, loadNormalize, menOf, readSave, saveTitle, withTitle, writeSave, type Man, type Province } from '../src/core/index.ts';
import { manSetsOf } from '../src/combat/index.ts';
import { KEY_TABLE } from '../src/input/keys.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { workDir } from './lib/data.ts';
import { click, key, newGame, OWN_PROVINCE_AT } from './lib/port-saves.ts';
import { diffFrom } from './lib/oracle.ts';

const DIR = join(workDir(), '32-teamhandler/team');
const RECREATE = 'ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock python3 -I stages/32-teamhandler/src/team_oracle.py shoot';
const SHIFT = 1, ALT = 2, CTRL = 4; // число: биты квалификатора (cIntuition +0xb0)
const SPACE = 0x51; // число: eKeyCode пробела
/** Доля клеток подчинённых, совпавших с эталоном после паузы. Остальные — разница хода (обход занятых клеток, очередь пути
 *  модуля боя, этап 8): и у эталона ~20 % подчинённых не стоят ровно на месте строя (клетка занята) — см. out/assumptions.md. */
const CELLS_SHARE = 0.85;
interface OMan { caste: number; hp: number; doing: number; x: number; y: number; fa: number; f8: number; grid: number; orient: number;
  places: number[]; leader?: number; formationLeading?: number; grids?: ({ w: number; h: number; template: number; cells: number[] } | null)[] }
interface Step { tag: string; keys: string[]; pf: number; slots?: (number | null)[]; count?: number; sets?: number[][]; men?: Record<string, OMan> }
const steps = (): Step[] => (existsSync(join(DIR, 'steps.json')) ? JSON.parse(readFileSync(join(DIR, 'steps.json'), 'utf8')) as Step[] : []);
const trim = (s: readonly (number | null)[]) => { const a = [...s]; while (a.length && a.at(-1) === null) a.pop(); return a; };
const MOD: Record<string, number> = { Shift_L: SHIFT, Alt_L: ALT, Control_L: CTRL };
const codeOf = (k: string): number => (k === 'space' ? SPACE : KEY_TABLE.indexOf(k.charCodeAt(0)));
const s16 = (v: number) => (v << 16) >> 16; // число: шаблон сетки — s16 (+0xc)
const s32 = (v: number) => v | 0;
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });

/** Строки ввода эталона → события оболочки порта (move/sleep — без действия). */
function replay(app: AppSession, lines: readonly string[]): void {
  let q = 0;
  for (const l of lines) {
    const [cmd, a, b] = l.split(' ');
    if (cmd === 'keydown' && MOD[a]) q |= MOD[a];
    else if (cmd === 'keyup' && MOD[a]) q &= ~MOD[a];
    else if (cmd === 'key') key(app, codeOf(a), q);
    else if (cmd === 'click') click(app, { x: +a, y: +b });
  }
}
const frames = (app: AppSession) => (app.game?.state.screen.kind === 'province' ? app.game.state.screen.frames : -1);
function toFrame(app: AppSession, pf: number): void { for (let i = 0; i < 2000 && frames(app) < pf; i++) app.tick(PROVINCE_FRAME_US); }
const prov = (app: AppSession): Province => app.game!.state.save.game.realm.provinces.items[25]!;

/** Расхождения шага: выделение, наборы, биты, отряды и сетки, клетки (settled). */
function compare(app: AppSession, s: Step, cells = { total: 0, off: [] as string[] }, unordered = false): string[] {
  const bad: string[] = [];
  const p = prov(app), by = new Map<number, Man>(menOf(p.men[0]).map(m => [m.index, m]));
  const leaderOf = new Map<number, number>();
  for (const g of p.men[0].groups) for (const m of g.members) leaderOf.set(m.index, g.leader.index);
  const sel = app.shell.prov!;
  const slots = trim(sel.selSlots ?? sel.selectedMen);
  if (JSON.stringify(slots) !== JSON.stringify(trim(s.slots ?? []))) bad.push(`выделение ${JSON.stringify(slots)} ≠ ${JSON.stringify(trim(s.slots ?? []))}`);
  const sets = manSetsOf(p, 0);
  const norm = (a: readonly number[]) => (unordered ? [...a].sort((x, y) => x - y) : a);
  for (let k = 0; k < 10; k++) // число: наборов на племя
    if (JSON.stringify(norm(sets[k])) !== JSON.stringify(norm(s.sets?.[k] ?? []))) bad.push(`набор ${k}: ${JSON.stringify(sets[k])} ≠ ${JSON.stringify(s.sets?.[k])}`);
  const teams = new Set<number>(); // члены отрядов и командиры с отрядом (места в сетках у остальных — не сверяются)
  for (const [i, o] of Object.entries(s.men ?? {})) { if (o.leader !== undefined) { teams.add(+i); teams.add(o.leader); } }
  for (const [i, o] of Object.entries(s.men ?? {})) {
    const m = by.get(+i);
    if (!m) { if (o.doing !== 10 && o.hp > 0) bad.push(`${i}: нет в порте`); continue; } // число: doing 10 — призрак
    if (m.unkFa !== o.fa) bad.push(`${i}: +0xfa ${m.unkFa} ≠ ${o.fa}`);
    if (!IS_LEADER_CASTE[o.caste] && (leaderOf.get(+i) ?? null) !== (o.leader ?? null)) bad.push(`${i}: командир ${leaderOf.get(+i)} ≠ ${o.leader}`);
    if (!teams.has(+i)) continue;
    if (m.unk1bc !== o.grid || m.unk1bd !== o.orient) bad.push(`${i}: сетка/поворот ${m.unk1bc}/${m.unk1bd} ≠ ${o.grid}/${o.orient}`);
    const pl = m.unk1be.map(s32);
    if (JSON.stringify(pl) !== JSON.stringify(o.places)) bad.push(`${i}: места ${JSON.stringify(pl)} ≠ ${JSON.stringify(o.places)}`);
    if (o.formationLeading !== undefined && (m.formationLeading ?? 0) !== o.formationLeading) bad.push(`${i}: formationLeading ${m.formationLeading} ≠ ${o.formationLeading}`);
    if (o.grids) o.grids.forEach((g, k) => {
      const pg = m.grids;
      if (!g) { if (pg) bad.push(`${i}: сетка ${k} есть только в порте`); return; }
      if (!pg) { bad.push(`${i}: сетки ${k} нет в порте`); return; }
      if (s16(pg.tail[k] ?? 0) !== g.template) bad.push(`${i}: шаблон сетки ${k} ${s16(pg.tail[k] ?? 0)} ≠ ${g.template}`);
      if (JSON.stringify(pg.cells[k]) !== JSON.stringify(g.cells)) bad.push(`${i}: клетки сетки ${k}`);
    });
    if (s.tag.endsWith('settled') && o.leader !== undefined) { cells.total++; if (m.x !== o.x || m.y !== o.y) cells.off.push(`${i}: (${m.x}, ${m.y}) ≠ (${o.x}, ${o.y})`); }
  }
  return bad;
}



describe('diag', () => {
  it('order', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await newGame(app);
    if (!app.shell.prov!.panel) key(app, SPACE);
    replay(app, ['keydown Alt_L', 'key h', 'keyup Alt_L', 'keydown Shift_L', 'keydown Alt_L', 'key f', 'keyup Alt_L', 'keyup Shift_L', 'click 720 446']);
    toFrame(app, 1200);
    const hero = () => menOf(prov(app).men[0]).find(m => m.index === 768)!;
    console.log('hero', hero().x, hero().y);
    for (const pt of [[300, 120], [200, 150], [400, 100], [300, 300], [150, 300]]) {
      key(app, codeOf('h'), ALT);
      click(app, { x: pt[0], y: pt[1] }, 2);
      app.tick(PROVINCE_FRAME_US); app.tick(PROVINCE_FRAME_US);
      const h = hero(); console.log('pt', pt, 'dest', JSON.stringify((h as any).combat?.mv?.destX), (h as any).combat?.mv?.destY, h.doing);
    }
  }, 600_000);
});
