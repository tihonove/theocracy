// Этап 32, кусок А: группы клавишами и строй против эталона (stages/32-teamhandler/src/team_oracle.py → work/32-teamhandler/team,
// манифест stages/32-teamhandler/out/manifest-team.sha256). Новая партия Prophecy, провинция 25, пробел — боковая панель.
// Порт: оболочка AppSession (тот же код, что на странице) получает те же клавиши и щелчки; перед шагом кадры провинции
// догоняют кадр эталона прошлой записи, после — кадр этой. После каждого шага сверяются с памятью эталона:
//   1) выделение — ячейки SelectedMen племени 0 (порядок ячеек, с дырами);
//   2) наборы cManSet (cProvince +0x400fc) и биты +0xfa у людей племени 0;
//   3) отряды: командир подчинённого (+0xc), активная сетка (+0x1bc), поворот (+0x1bd), formationLeading (+0x20c), места
//      в 4 сетках (+0x1be) у членов отрядов, клетки и шаблон сеток (+0x1e8);
//   4) после паузы «settled» — клетки людей отряда (строй в деле) — все = эталону;
//   5) каждый кадр трассы trace.jsonl (снимок на кадр провинции до сохранения) — клетки и ГСЧ: ввод шагов строя — в кадр
//      исполнения команды у эталона (след в трассе), люди на барьерах init.dat — как у эталона (tests/lib/team-trace.ts).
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
import { fixBarrierMen, planOf, TraceRun, type Row } from './lib/team-trace.ts';

const DIR = join(workDir(), '32-teamhandler/team');
const RECREATE = 'ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock python3 -I stages/32-teamhandler/src/team_oracle.py shoot';
const SHIFT = 1, ALT = 2, CTRL = 4; // число: биты квалификатора (cIntuition +0xb0)
const SPACE = 0x51; // число: eKeyCode пробела
const HERO = 768; // число: герой №768
interface OMan { caste: number; hp: number; doing: number; x: number; y: number; fa: number; f8: number; grid: number; orient: number;
  places: number[]; leader?: number; formationLeading?: number; grids?: ({ w: number; h: number; template: number; cells: number[] } | null)[] }
interface Step { tag: string; keys: string[]; pf: number; pfBefore?: number | null; slots?: (number | null)[]; count?: number; sets?: number[][]; men?: Record<string, OMan> }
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

describe('группы клавишами и строй: память эталона = порту', () => {
  const all = steps();
  const rows: Row[] = existsSync(join(DIR, 'trace.jsonl')) ? readFileSync(join(DIR, 'trace.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as Row) : [];
  it.runIf(all.length > 0 && rows.length > 0)('после каждого шага: выделение, наборы, биты +0xfa, отряды, сетки строя, клетки строя; каждый кадр — люди и ГСЧ', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await newGame(app);
    if (!app.shell.prov!.panel) key(app, SPACE);
    expect(fixBarrierMen(app, rows, 25)).toEqual([]); // этап 36: 55, 56, 762 на барьерах init.dat при входе переносит FUN_081cd500 — в клетки первого снимка эталона (до этапа 36 — [55, 56, 762])
    const before = all.slice(1, all.findIndex(s => s.tag === 'reentered'));
    const plan = planOf(before, rows, HERO);
    for (const t of ['group', 'form-2', 'form-3', 'form-4', 'turn-j', 'turn-b', 'turn-b2', 'form-1']) expect(plan.find(p => p.tag === t)?.e ?? null).not.toBeNull();
    const run = new TraceRun(app, rows, plan, 25, HERO); // число: провинция 25
    const report: string[] = [];
    let ok = 0;
    for (const s of all) {
      if (s.tag === 'reentered') break; // после сохранения — отдельный тест по team.tsg
      run.advance(Math.min(s.pf, rows.at(-1)!.f));
      toFrame(app, s.pf);
      const cells = { total: 0, off: [] as string[] };
      const bad = compare(app, s, cells);
      if (bad.length) report.push(`${s.tag} (pf ${s.pf}, порт ${frames(app)}): ${bad.slice(0, 8).join('; ')}${bad.length > 8 ? ` … ещё ${bad.length - 8}` : ''}`);
      else ok++;
      if (cells.total) { // строй в деле: клетки подчинённых после паузы — все = эталону
        console.log(`${s.tag}: клетки отряда — ${cells.total - cells.off.length} из ${cells.total}${cells.off.length ? `; иначе: ${cells.off.join('; ')}` : ''}`);
        if (cells.off.length) report.push(`${s.tag}: клеток совпало ${cells.total - cells.off.length} из ${cells.total}`);
      }
    }
    console.log(`шагов совпало: ${ok} из ${all.findIndex(s => s.tag === 'reentered')}; кадров трассы сверено: ${run.checked}, первый с расхождением: ${run.firstBad < 0 ? 'нет' : run.firstBad}; снимков до контрольной суммы: ${run.noSleep}`);
    expect(run.checked).toBe(rows.length);
    expect(run.noSleep).toBeLessThanOrEqual(Math.ceil(rows.length / 100)); // число: не больше 1 % кадров
    expect([...run.report, ...report]).toEqual([]);
  }, 600_000);
  it('запись есть', () => { if (!all.length || !rows.length) console.warn(`нет записи ${DIR} — снять: ${RECREATE}`); });
});

describe('team.tsg эталона (группы +0xfa и строй): без потерь и наборы после входа', () => {
  const file = join(DIR, 'team.tsg');
  it.runIf(existsSync(file))('readSave → writeSave побайтно с 0x40; биты +0xfa и строй — в сохранении', () => {
    const X = new Uint8Array(readFileSync(file));
    const s = readSave(X);
    const out = writeSave(withTitle(s, saveTitle(s)));
    expect(out.length).toBe(X.length);
    expect(diffFrom(out, X)).toBe(0);
    const p = s.game.realm.provinces.items[25]!;
    const men = menOf(p.men[0]);
    expect(men.some(m => m.unkFa !== 0)).toBe(true);
    expect(p.men[0].groups.some(g => g.members.length > 0 && g.leader.grids)).toBe(true);
    // цикл загрузки порта (loadNormalize: Д-1) → запись → чтение — те же поля групп и строя
    const again = readSave(writeSave(withTitle(loadNormalize(readSave(X)), saveTitle(s))));
    const key = (m: Man) => JSON.stringify([m.index, m.unkFa, m.unk1bc, m.unk1bd, m.unk1be, m.formationLeading, m.grids]);
    expect(menOf(again.game.realm.provinces.items[25]!.men[0]).map(key).sort()).toEqual(men.map(key).sort());
  });
});

describe('после загрузки team.tsg и входа: наборы из битов (Man_PlaceOnMap), вызов группы, UNGROUP одного командира', () => {
  const all = steps(), file = join(DIR, 'team.tsg');
  const after = all.slice(all.findIndex(s => s.tag === 'reentered'));
  it.runIf(existsSync(file) && after.length > 0 && after[0].tag === 'reentered')('шаги reentered, recall-5, sel-hero2, ungroup = эталону', async () => {
    const saves = memoryStore();
    await saves.putMany([[slotPath(0), new Uint8Array(readFileSync(file))]]);
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, saves);
    click(app, center(app.lay.menu.buttons.find(b => b.id === 'load')!.rect)); await app.settled();
    click(app, center(app.lay.saveLoad.slots[0])); await app.settled(); app.tick(0);
    expect(app.shell.screen).toBe('realm');
    click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0);
    expect(app.shell.screen).toBe('game');
    if (!app.shell.prov!.panel) key(app, SPACE);
    const report: string[] = [];
    for (const s of after) {
      if (s.keys.length) replay(app, s.keys);
      for (let i = 0; i < 3; i++) app.tick(PROVINCE_FRAME_US); // число: кадры — исполнить команды «трубы»
      // порядок подчинённых в списке после загрузки у порта обратный эталону (loadNormalize этапа 5 переворачивает при
      // загрузке, а оригинал — где-то при выходе/сохранении ❓; «Входящие» этапа 5): наборы сверяются как мультимножества
      const bad = compare(app, s, undefined, true);
      if (bad.length) report.push(`${s.tag}: ${bad.slice(0, 8).join('; ')}${bad.length > 8 ? ` … ещё ${bad.length - 8}` : ''}`);
    }
    expect(report).toEqual([]);
  }, 300_000);
});

describe('запись эталона = манифесту stages/32-teamhandler/out/manifest-team.sha256', () => {
  const man = join(repoRoot, 'stages/32-teamhandler/out/manifest-team.sha256');
  it.runIf(existsSync(join(DIR, 'steps.json')))('sha256 каждого файла', () => {
    const m = parseManifest(readFileSync(man, 'utf8'));
    expect(m.length).toBeGreaterThanOrEqual(3); // число: steps.json, team.tsg, кадры
    const bad = m.filter(e => createHash('sha256').update(readFileSync(join(workDir(), e.path))).digest('hex') !== e.sha256).map(e => e.path);
    expect(bad).toEqual([]);
  });
});
