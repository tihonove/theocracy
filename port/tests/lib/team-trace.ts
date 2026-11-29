// Этап 32, кусок В: сверка порта с трассой эталона «снимок на каждый кадр провинции» (Tracer —
// stages/32-teamhandler/src/teamfight_oracle.py; записи team/trace.jsonl и teamfight/trace.jsonl).
//
// Кадр ввода. Живой эталон получает ввод по настенным часам — кадр, в котором команда исполнилась, виден в трассе по её
// следу в памяти (кадр E). Порт подаёт тот же ввод оболочке в кадре E − 1: команда «трубы» исполняется в следующем
// cProvince::Do (как у оригинала: «труба» разбирается в Do). Прямая запись из цикла окна построений (радио строя —
// +0x1bc := новая, FUN_08180230) идёт после Do кадра E (снимок E её уже видит), люди отвечают в Do кадра E + 1 — порту
// ввод в кадре E. Шаги без следа в памяти (выделение клавишами, наборы Ctrl + цифра, открытие окна) — в кадре pfBefore
// записи (до ввода).
//
// Вход: трое (№55, 56, 762) стоят на клетках-барьерах из init.dat (тип клетки 4 — PASS 0), у эталона с первого снимка —
// в соседних проходимых. С этапа 36 их переносит и порт (FUN_081ca040 → FUN_081cd500, core/placemen.ts) — в те же клетки;
// fixBarrierMen остаётся проверкой: ставит несовпавших в клетки первого снимка эталона до первого кадра (ожидается — никого).
import { PROVINCE_FRAME_US, menOf, type Man, type Province } from '../../src/core/index.ts';
import type { AppSession } from '../../src/app/session.ts';
import { KEY_TABLE } from '../../src/input/keys.ts';

/** Строка трассы: кадр, ГСЧ RandomServer {count, x}, люди племени 0, шаблоны 4 сеток героя. */
export type Row = { f: number; rng: [number, number]; men: Record<string, number[]>; tpl: (number | null)[] | null };
// поля человека: [x, y, doing, mode, status, командир, сетка, поворот, destX, destY, ST, скорость, кадр, endFrame,
// накопитель шага, направление, …] (старые записи — до destY)
export const F = { x: 0, y: 1, doing: 2, mode: 3, status: 4, leader: 5, grid: 6, orient: 7, destX: 8, st: 10 } as const; // число: индексы полей
const SHIFT = 1, ALT = 2, CTRL = 4; // число: биты квалификатора
const SPACE = 0x51, ESC = 1, RIGHT = 2; // число: eKeyCode пробела, Escape; правая кнопка мыши
const MOD: Record<string, number> = { Shift_L: SHIFT, Alt_L: ALT, Control_L: CTRL };
const codeOf = (k: string): number => (k === 'space' ? SPACE : k === 'Escape' ? ESC : KEY_TABLE.indexOf(k.charCodeAt(0)));
const MODE_FOLLOW = 10; // число: mode 10 Follow — сбор строя 0x33

/** Строки ввода эталона (out/input) → события оболочки порта. */
export function replay(app: AppSession, lines: readonly string[]): void {
  let q = 0, p = { x: 0, y: 0 };
  const ev = (e: Parameters<AppSession['input']>[0]) => { app.input(e); app.tick(0); };
  for (const l of lines) {
    const [cmd, a, b] = l.split(' ');
    if (cmd === 'keydown' && MOD[a]) q |= MOD[a];
    else if (cmd === 'keyup' && MOD[a]) q &= ~MOD[a];
    else if (cmd === 'key') ev({ kind: 'key', code: codeOf(a), qualifier: q });
    else if (cmd === 'move') { p = { x: +a, y: +b }; ev({ kind: 'move', ...p }); }
    else if (cmd === 'click' || cmd === 'rclick') {
      p = { x: +a, y: +b };
      const button = cmd === 'rclick' ? RIGHT : 0;
      ev({ kind: 'move', ...p }); ev({ kind: 'down', ...p, button, qualifier: q }); ev({ kind: 'up', ...p, button, qualifier: q });
    }
  }
}
export const frames = (app: AppSession): number => (app.game?.state.screen.kind === 'province' ? app.game.state.screen.frames : -1);
const prov = (app: AppSession, n: number): Province => app.game!.state.save.game.realm.provinces.items[n]!;
const menMap = (app: AppSession, n: number) => new Map<number, Man>(menOf(prov(app, n).men[0]!).map(m => [m.index, m]));

/** Люди на клетках-барьерах init.dat → клетки первого снимка эталона (см. шапку). Итог — их номера. */
export function fixBarrierMen(app: AppSession, rows: readonly Row[], province: number): number[] {
  const fixed: number[] = [];
  for (const [i, m] of menMap(app, province)) {
    const o = rows[0].men[String(i)];
    if (o && m.doing === 0 && (m.x !== o[F.x] || m.y !== o[F.y])) { m.x = o[F.x]; m.y = o[F.y]; fixed.push(i); } // число: doing 0 — стоит
  }
  return fixed.sort((a, b) => a - b);
}

/** Кадр, в котором команда шага исполнилась у эталона (след в памяти после pfBefore); null — шаг без следа. */
export function effectFrame(tag: string, rows: readonly Row[], from: number, hero: number): number | null {
  const after = rows.filter(r => r.f > from);
  const h = (r: Row) => r.men[String(hero)]!;
  const at = (pred: (r: Row, prev: Row) => boolean) => { for (let i = 1; i < after.length; i++) if (pred(after[i]!, after[i - 1]!)) return after[i]!.f; return null; };
  const members = (r: Row) => Object.values(r.men).filter(v => v[F.leader] === hero);
  if (tag === 'group') return after.find(r => members(r).length > 0)?.f ?? null;
  if (/^form-\d$/.test(tag)) return at((r, p) => h(r)[F.grid] !== h(p)[F.grid]);
  if (/^tpl-\d$/.test(tag)) return at((r, p) => JSON.stringify(r.tpl) !== JSON.stringify(p.tpl));
  if (tag === 'exit') return after.find(r => members(r).some(v => v[F.mode] === MODE_FOLLOW))?.f ?? null;
  if (/^turn-[jb]\d?$/.test(tag)) return at((r, p) => h(r)[F.orient] !== h(p)[F.orient]);
  if (tag === 'order') return at((r, p) => h(r)[F.destX] !== h(p)[F.destX]);
  return null;
}

export interface PlanStep { at: number; keys: string[]; tag: string; e: number | null; direct: boolean }
/** План ввода: кадр подачи каждого шага (см. шапку). `direct` — теги прямой записи окна. */
export function planOf(steps: readonly { tag: string; keys: string[]; pfBefore?: number | null }[], rows: readonly Row[], hero: number, direct: ReadonlySet<string> = new Set()): PlanStep[] {
  const out: PlanStep[] = [];
  for (const s of steps) {
    const keys = s.keys.filter(k => k !== 'settle');
    if (!keys.length || s.pfBefore === undefined || s.pfBefore === null) continue;
    const e = effectFrame(s.tag, rows, s.pfBefore, hero), d = direct.has(s.tag);
    out.push({ at: e === null ? s.pfBefore : e - (d ? 0 : 1), keys, tag: s.tag, e, direct: d });
  }
  return out;
}

/** Прогон порта по трассе: тикает кадры, подаёт ввод по плану, в каждом кадре трассы сверяет людей, ГСЧ, отряд героя. */
export class TraceRun {
  report: string[] = [];
  checked = 0; firstBad = -1; noSleep = 0;
  private done = new Set<PlanStep>();
  private byF: Map<number, Row>;
  private app: AppSession; private plan: readonly PlanStep[]; private province: number; private hero: number;
  constructor(app: AppSession, rows: readonly Row[], plan: readonly PlanStep[], province: number, hero: number) {
    this.app = app; this.plan = plan; this.province = province; this.hero = hero;
    this.byF = new Map(rows.map(r => [r.f, r]));
  }
  /** Кадры до `f` включительно. */
  advance(f: number): void {
    const app = this.app;
    for (let guard = 0; frames(app) < f && guard < 100000; guard++) { // число: предел тактов
      for (const p of this.plan) if (!this.done.has(p) && p.at <= frames(app)) { this.done.add(p); replay(app, p.keys); }
      app.tick(PROVINCE_FRAME_US);
      const r = this.byF.get(frames(app));
      if (r) this.check(r);
    }
  }
  private check(r: Row): void {
    const app = this.app, by = menMap(app, this.province), bad: string[] = [];
    // снимок эталона — уже с Rnd контрольной суммы следующего кадра (FUN_081d7770; как combat-walk-exact): count = порт + 1;
    // снимок без паузы Sleep (кадр не уложился во время) — до контрольной суммы: count = порт (считается отдельно)
    const pc = app.game!.state.rng.main.count;
    if (r.rng[0] === pc) this.noSleep++;
    else if (pc + 1 !== r.rng[0]) bad.push(`ГСЧ ${pc + 1} ≠ ${r.rng[0]}`);
    for (const [i, o] of Object.entries(r.men)) {
      const m = by.get(+i);
      if (!m) { bad.push(`${i}: нет у порта`); continue; }
      if (m.x !== o[F.x] || m.y !== o[F.y]) bad.push(`${i}: (${m.x}, ${m.y}) ≠ (${o[F.x]}, ${o[F.y]})`);
      if (o.length > F.st && m.cur[1] !== o[F.st]) bad.push(`${i}: ST ${m.cur[1]} ≠ ${o[F.st]}`);
    }
    const h = by.get(this.hero)!, ho = r.men[String(this.hero)]!;
    const directAt = this.plan.some(p => p.direct && p.e === r.f); // снимок E — уже после записи окна, порт — в E + 1
    if ((h.unk1bc !== ho[F.grid] && !directAt) || h.unk1bd !== ho[F.orient]) bad.push(`герой: сетка/поворот ${h.unk1bc}/${h.unk1bd} ≠ ${ho[F.grid]}/${ho[F.orient]}`);
    const tpl = [0, 1, 2, 3].map(k => (h.grids ? ((h.grids.tail[k] ?? 0) << 16) >> 16 : null)); // число: 4 сетки, s16 шаблона
    if (r.tpl && JSON.stringify(tpl) !== JSON.stringify(r.tpl)) bad.push(`шаблоны ${JSON.stringify(tpl)} ≠ ${JSON.stringify(r.tpl)}`);
    const want = Object.entries(r.men).filter(([, o]) => o[F.leader] === this.hero).map(([i]) => +i).sort((a, b) => a - b);
    const got = prov(app, this.province).men[0]!.groups.find(g => g.leader.index === this.hero)?.members.map(m => m.index).sort((a, b) => a - b) ?? [];
    if (JSON.stringify(want) !== JSON.stringify(got)) bad.push(`отряд героя: ${got.length} ≠ ${want.length}`);
    this.checked++;
    if (bad.length) {
      if (this.firstBad < 0) this.firstBad = r.f;
      if (this.report.length < 12) this.report.push(`@${r.f}: ${bad.slice(0, 6).join('; ')}${bad.length > 6 ? ` … ещё ${bad.length - 6}` : ''}`); // число: строк отчёта
    }
  }
}
