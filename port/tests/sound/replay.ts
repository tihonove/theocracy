// Сценарии звука против эталона (этап 21, критерий 3): запись эталона (stages/21-sound/out/records/<имя>.sound.log: журнал
// звуков + ввод сценария, положенный на кадры — строки «# in f= pf= …», см. src/soundlog.py inputs) → тот же ввод в порт
// через AppSession (тот же код, что у страницы play.html: оболочка, ввод, команды, камера вида, звук интерфейса) → журнал
// звуков порта → сверка с записью.
//
// Такт: ввод, пришедший в кадр f эталона (pf — счётчик кадров провинции в начале кадра f), игра разбирает до кадра провинции
// pf+1 (✅ кнопки: звук нажатия — в кадре f после «down»). Порт: событие ввода → такт PROVINCE_FRAME_US (кадр pf+1). Вне
// провинции (меню, Realm) кадров провинции нет — ввод подаётся по порядку, между событиями — время по ms записи.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppSession, slotPath } from '../../src/app/session.ts';
import { keyCodeOf } from '../../src/input/index.ts';
import { memoryStore } from '../../src/platform/store.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { PROVINCE_FRAME_US, type ModuleRegistry } from '../../src/core/index.ts';
import { PLAY_MODULES, REGISTRY } from '../../src/registry.ts';
import { originalSound, parseLine, type Sound, type SoundLogLine } from '../../src/sound/index.ts';
import { gameFile, workFile } from '../lib/data.ts';
import { mapWindow } from '../../src/view/province/index.ts';
import { parseWav } from '@loaders/formats/wav.ts';
import { STAGE21 } from './lib.ts';

export interface RecInput { f: number; pf: number; ms: number; kind: string; x?: number; y?: number; b?: number; k?: string;
  /** Этап 30: дата Realm кадра ввода (срезы сквозной партии, «D=»; −1 — Realm нет). */
  D?: number }
export interface RecLine extends SoundLogLine { f: number; ms: number; ao?: string; ret?: string; day?: number }
export interface RecCam { f: number; pf: number; view: number; x: number; y: number; w: number; h: number }
export interface Rec { name: string; lines: RecLine[]; inputs: RecInput[]; cams: RecCam[]; probes: Map<string, number>; last: number }

const num = (t: string, k: string): number | undefined => { const m = new RegExp(`\\b${k}=(-?\\d+)`).exec(t); return m ? Number(m[1]) : undefined; };

/** Запись эталона: строки журнала (без end — момент «доиграл» зависит от реального времени), ввод, камера, число зондов. */
export function readRec(name: string, dir = join(STAGE21, 'out/records')): Rec {
  const text = readFileSync(join(dir, `${name}.sound.log`), 'utf8').split('\n');
  const lines: RecLine[] = [], inputs: RecInput[] = [], cams: RecCam[] = [], probes = new Map<string, number>();
  let last = 0;
  for (const t of text) {
    const lm = /^# last f=\d+ pf=(\d+)/.exec(t);
    if (lm) { last = Number(lm[1]); continue; }
    if (t.startsWith('# сжато')) for (const m of t.matchAll(/(data\/sounds\/\S+) ×(\d+)/g)) probes.set(m[1], Number(m[2]));
    const im = /^# in f=(\d+) pf=(\d+) ms=(\d+) (\w+)(.*)$/.exec(t);
    if (im) {
      const r: RecInput = { f: +im[1], pf: +im[2], ms: +im[3], kind: im[4] };
      for (const m of im[5].matchAll(/(\w)=(\S+)/g)) (r as unknown as Record<string, unknown>)[m[1]] = m[1] === 'k' ? m[2] : Number(m[2]);
      inputs.push(r);
      continue;
    }
    if (/ ev=cam /.test(t)) { cams.push({ f: num(t, 'f')!, pf: num(t, 'pf')!, view: num(t, 'view')!, x: num(t, 'x')!, y: num(t, 'y')!, w: num(t, 'w')!, h: num(t, 'h')! }); continue; }
    const l = parseLine(t);
    if (!l || l.ev === 'end') continue;
    lines.push({ ...l, f: num(t, 'f')!, ms: num(t, 'ms')!, day: num(t, 'day'), ao: /\bao=(\S+)/.exec(t)?.[1], ret: /\bret=(\S+)/.exec(t)?.[1] });
  }
  return { name, lines, inputs, cams, probes, last };
}

/** Клавиша записи (keysym X) → eKeyCode порта. */
const KEYS: Record<string, string> = { Escape: 'Escape', Return: 'Enter', space: ' ',
  // этап 30: keysym сценария числом (play2_oracle.py KEYS — кнопки заклинаний 0…5)
  '0xff63': 'Insert', '0xffff': 'Delete', '0xff50': 'Home', '0xff57': 'End', '0xff55': 'PageUp', '0xff56': 'PageDown' };
const keyOf = (k: string) => keyCodeOf(KEYS[k] ?? k);

/** Длина сэмпла для порта: у эталона микшер работает «затвором» — кусок 2205 отсчётов (0,1 с при 22050 Гц) на кадр
 *  (oracle-soundlog.md «Ограничения»), т. е. сэмпл звучит ⌈отсчётов·22050/частота/2205⌉ кадров; в порте кадр провинции —
 *  PROVINCE_FRAME_US, столько же кадров. Момент end не сверяется, но от него зависит, свободен ли канал. */
const MIX_RATE = 22050, CHUNK = 2205; // число: OSS 22050 Гц, кусок микшера частота/10 (libmvos+0x92ba0)
const lenCache = new Map<string, number>();
export function oracleLengthUs(file: string): number {
  let n = lenCache.get(file);
  if (n === undefined) { const w = parseWav(gameFile(file)); n = Math.ceil((w.frames * MIX_RATE) / w.fmt.sampleRate / CHUNK) * PROVINCE_FRAME_US; lenCache.set(file, n); }
  return n;
}

export interface Replay { app: AppSession; snd: Sound; log: SoundLogLine[]; cams: RecCam[] }

/** Старт: новая партия (меню) или сохранение в слоте 1 (Load) — как у эталона (`--saves`). */
async function open(save: string | null, snd: Sound): Promise<AppSession> {
  const saves = memoryStore();
  if (save) await saves.putMany([[slotPath(0), workFile(save)]]);
  const reg: ModuleRegistry = { ...REGISTRY, sound: { ...REGISTRY.sound, test: () => snd } };
  return AppSession.open(diskFiles(), PLAY_MODULES.replace(/sound=\w+/, 'sound=test'), reg, saves);
}

const inProvince = (app: AppSession) => app.shell.screen === 'game' && app.game?.state.screen.kind === 'province';
const frames = (app: AppSession) => (app.game?.state.screen.kind === 'province' ? app.game.state.screen.frames : 0);

/**
 * Прогон записи в порте: ввод по кадрам эталона, затем `tail` кадров провинции (или до последнего кадра записи). Камера порта
 * после каждого кадра провинции — в `cams` (для сверки с ev=cam).
 */
export type ConsoleHook = (app: AppSession, cmd: string, at: { x: number; y: number }) => void;

/** Консоль эталона (подмостки: SIGURG → cVOConsole::Edit, набор, Return, Alt+C) — в порте консоли нет: набранная строка
 *  исполняется хуком сценария в кадре Return, клавиши консоли игре не подаются. */
export async function replay(rec: Rec, save: string | null, o: { until?: number; console?: ConsoleHook; days?: ReadonlyMap<number, number> } = {}): Promise<Replay> {
  const snd = originalSound({ lengthUs: oracleLengthUs, frameClockUs: PROVINCE_FRAME_US });
  const app = await open(save, snd);
  const cams: RecCam[] = [];
  let lastMs = 0, lastKey = '';
  const lastPf = o.until ?? (rec.last || Math.max(0, ...rec.lines.map(l => l.pf), ...rec.inputs.map(i => i.pf + 1)));
  // окно карты — как ev=cam эталона (+0x40dc8: ширина/высота; этап 24 — выезд боковой панели меняет ширину по кадрам)
  const camNow = () => { const c = app.shell.prov; if (!c || !inProvince(app)) return; const w = mapWindow(c.panel, c.slide?.off); const k = `${c.viewId},${c.view.x},${c.view.y},${w.w},${w.h}`; if (k !== lastKey) { lastKey = k; cams.push({ f: 0, pf: frames(app), view: c.viewId, x: c.view.x, y: c.view.y, w: w.w, h: w.h }); } };
  let typing: string | null = null;
  const send = async (i: RecInput) => {
    const x = i.x ?? mouse.x, y = i.y ?? mouse.y;
    if (i.kind === 'console') { typing = ''; return; }
    if (typing !== null && (i.kind === 'keydown' || i.kind === 'keyup')) {
      if (i.kind === 'keydown' && i.k === 'Return') { o.console?.(app, typing, mouse); typing = '#'; }
      else if (i.kind === 'keydown' && typing !== '#') typing += i.k === 'space' ? ' ' : i.k;
      else if (i.kind === 'keyup' && i.k === 'Alt_L') typing = null;
      return;
    }
    if (i.kind === 'move') { mouse = { x, y }; app.input({ kind: 'move', x, y }); }
    else if (i.kind === 'down' || i.kind === 'up') app.input({ kind: i.kind, x: mouse.x, y: mouse.y, button: i.b === 3 ? 2 : 0 }); // число: X кнопка 3 — правая (порт 2)
    else if (i.kind === 'keydown') app.input({ kind: 'key', code: keyOf(i.k!), qualifier: 0 });
    else if (i.kind === 'keyup') app.input({ kind: 'keyup', code: keyOf(i.k!) });
    await app.settled();
  };
  let mouse = { x: 0, y: 0 };
  const STEP = 50_000; // число: мкс — шаг часов вне провинции (меню, Realm: курсор, анимации окон)
  const until = (ms: number) => { while (lastMs + STEP / 1000 <= ms && !inProvince(app)) { app.tick(STEP); lastMs += STEP / 1000; } lastMs = Math.max(lastMs, ms); };
  // этап 30 (o.days — сквозная партия: дата → мс её первого кадра у эталона): часы Realm по дате ввода эталона (D), а не по мс: долгие отрезки Realm у эталона
  // идут по реальному времени (сутки ≥ мс_на_сутки, кадры неровные), и порт по мс уходит на сутки-другие. До ввода с датой D
  // порт догоняет до D такими же шагами и дальше D не идёт (шаг — не дальше конца суток: timer.elapsedUs, time.ts).
  const day = () => app.game?.state.save.game.realm.day ?? -1;
  // окно, вставшее посреди суточного шага (брифинг, «Starving»), у эталона держит дату D (снимок — до конца шага), у порта —
  // после шага D (дата уже D+1): если эталон стоит на дате D дольше трёх суток своего темпа, а у порта время идёт, — шаг D
  // порт делает (до D+1 или до запирания окном)
  const untilDay = (d: number, ms: number) => {
    for (let k = 0; k < 1e5 && !inProvince(app) && app.game && !app.game.state.timer.locks && day() < d; k++) { app.tick(STEP); lastMs += STEP / 1000; } // число: предел шагов (время стоит — не ждать)
    // этап 40: проверка «эталон стоит на D» — после догона до D (раньше — только если порт уже был на D: окно, вставшее на D, у
    // порта открывалось лишь со следующим вводом — брифинг c7)
    const g0 = app.game, since = o.days?.get(d);
    if (g0 && since !== undefined && !inProvince(app) && day() === d && !g0.state.timer.locks && ms - since > 3 * g0.state.save.game.realm.msPerDay) { // число: трое суток темпа
      for (let k = 0; k < 1e5 && !inProvince(app) && !g0.state.timer.locks && day() === d; k++) { app.tick(STEP); lastMs += STEP / 1000; } // число: предел шагов
      lastMs = Math.max(lastMs, ms);
      return;
    }
    const g = app.game;
    if (g && !inProvince(app) && day() === d) {
      for (let k = 0; k < 1e5 && lastMs + STEP / 1000 <= ms && !inProvince(app) && day() === d; k++) { // число: предел шагов
        const left = g.state.save.game.realm.msPerDay * 1000 - g.state.timer.elapsedUs; // число: мс → мкс
        const dt = g.state.timer.locks > 0 ? STEP : Math.min(STEP, left - 1);
        if (dt <= 0) break;
        app.tick(dt); lastMs += dt / 1000;
      }
    }
    lastMs = Math.max(lastMs, ms);
  };
  for (const i of rec.inputs) {
    if (inProvince(app)) {
      // кадры провинции до pf ввода: ввод — перед кадром pf+1
      while (inProvince(app) && frames(app) < i.pf) { app.tick(PROVINCE_FRAME_US); camNow(); }
      lastMs = i.ms;
    } else if (app.missionWins.modal) {
      // этап 40: окно миссии открыто (партия стоит — session.missionTick): часы звука идут до ввода, сначала окно открывается
      // (файлы — settled), чтобы его звуки (запирание времени — кнопка паузы) прозвучали в своё время, а не вместе с вводом
      await app.settled();
      while (lastMs + STEP / 1000 <= i.ms) { app.tick(STEP); lastMs += STEP / 1000; await app.settled(); } // окно открывается в такте (openNext) — дождаться
      lastMs = Math.max(lastMs, i.ms);
    } else if (o.days && i.D !== undefined && i.D >= 0 && app.game) untilDay(i.D, i.ms); else until(i.ms);
    await send(i);
    // вне провинции — такт длиной в кадр: часы звука идут, как у эталона кусок микшера за кадр f (короткий сэмпл кнопки
    // Realm доигрывает до первого кадра провинции ✅ enter-22); вход в провинцию — её кадр 1 в этом же такте
    if (!inProvince(app)) {
      const g = app.game, left = g && o.days && !g.state.timer.locks && g.state.screen.kind === 'realm' ? g.state.save.game.realm.msPerDay * 1000 - g.state.timer.elapsedUs - 1 : Infinity; // число: мс → мкс
      const dt = Math.max(0, Math.min(PROVINCE_FRAME_US, left)); // этап 30 (o.days): такт после ввода — не через конец суток
      app.tick(dt); lastMs += dt / 1000; camNow();
    }
  }
  while (inProvince(app) && frames(app) < lastPf) { app.tick(PROVINCE_FRAME_US); camNow(); }
  return { app, snd, log: snd.log as SoundLogLine[], cams };
}

/** Журнал порта как у сжатой записи: без end и без пар loop+stop одного AO в одном кадре (зонды построек) — их число по файлам. */
export function compactPort(log: readonly SoundLogLine[]): { lines: SoundLogLine[]; probes: Map<string, number> } {
  const drop = new Set<number>(), probes = new Map<string, number>(), open = new Map<string, number>();
  log.forEach((l, i) => {
    const k = `${l.srv}:${l.file}:${l.ch}`;
    if (l.ev === 'loop' && l.ch >= 0) open.set(k, i);
    else if (l.ev === 'stop' && open.has(k)) {
      const j = open.get(k)!; open.delete(k);
      if (log[j].pf === l.pf && l.pf > 0) { drop.add(i).add(j); probes.set(l.file, (probes.get(l.file) ?? 0) + 1); }
    }
  });
  return { lines: log.filter((l, i) => !drop.has(i) && l.ev !== 'end'), probes };
}

/** Ключ строки для сверки: кадр провинции, событие, сэмпл, громкость, приоритет, канал, вытесненный, прежний канал. */
export function lineKey(l: SoundLogLine): string {
  const f = (x: string | undefined) => x?.replace('data/sounds/', '');
  return [l.pf, l.ev, f(l.file), l.L, l.R, l.pri, l.ch, f(l.evict), l.was].filter(x => x !== undefined).join(' ');
}

/** Разница двух последовательностей (LCS): строки эталона, которых нет у порта (−), и порта, которых нет у эталона (+). */
export function seqDiff(a: readonly string[], b: readonly string[]): string[] {
  const n = a.length, m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out: string[] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) out.push(`− ${a[i++]}`); else out.push(`+ ${b[j++]}`);
  }
  while (i < n) out.push(`− ${a[i++]}`);
  while (j < m) out.push(`+ ${b[j++]}`);
  return out;
}

export interface Verdict { srv: Record<number, { oracle: number; port: number; same: number; diff: string[] }>; probes: { oracle: [string, number][]; port: [string, number][] } }

/** Сверка записи и журнала порта по серверам: сервер интерфейса (0) и игры (1) независимы (свои каналы), порядок строк
 *  между ними не важен; строки pf=0 (меню, Realm) — по порядку. Зонды построек (пары loop+stop в кадре) — числом по файлу. */
export function verdict(rec: Rec, log: readonly SoundLogLine[], o: { shift?: (pf: number) => number } = {}): Verdict {
  const p = compactPort(o.shift ? log.map(l => ({ ...l, pf: o.shift!(l.pf) })) : log);
  const srv: Verdict['srv'] = {};
  for (const s of [0, 1]) {
    const a = rec.lines.filter(l => l.srv === s).map(lineKey), b = p.lines.filter(l => l.srv === s).map(lineKey);
    const diff = seqDiff(a, b);
    srv[s] = { oracle: a.length, port: b.length, same: a.length - diff.filter(d => d.startsWith('−')).length, diff };
  }
  const sorted = (m: Map<string, number>) => [...m].sort((x, y) => x[0].localeCompare(y[0]));
  return { srv, probes: { oracle: sorted(rec.probes), port: sorted(p.probes) } };
}

/**
 * Нестрогая сверка (бой, заклинания): выбор сэмпла человека — по двум числам ИГРОВОГО ГСЧ (FUN_0809fec0, sound-code.md §5), а
 * ГСЧ порта и эталона в этих сценариях расходятся (консоль эталона, птицы, переминание — этапы 8, 9); от них же — приоритет
 * (громкость AO второго выбора) и кадр (фаза анимации). Ключ: событие, сэмпл (у людей — «группа», любой сэмпл той же группы
 * класса), громкость L/R. Кадр — отдельно: разброс pf по совпавшим строкам.
 */
export function looseVerdict(rec: Rec, log: readonly SoundLogLine[], groupOf: (file: string) => string): { oracle: number; port: number; same: number; diff: string[]; dpf: number[] } {
  const p = compactPort(log).lines.filter(l => l.srv === 1 && l.pf > 0), o = rec.lines.filter(l => l.srv === 1 && l.pf > 0);
  const key = (l: SoundLogLine) => [l.ev, groupOf(l.file), l.L, l.R].join(' ');
  const a = o.map(key), b = p.map(key);
  const diff = seqDiff(a, b);
  // разброс кадров по совпавшим (LCS, тем же проходом)
  const n = a.length, m = b.length, L = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const dpf: number[] = [];
  for (let i = 0, j = 0; i < n && j < m;) { if (a[i] === b[j]) { dpf.push(p[j].pf - o[i].pf); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  return { oracle: a.length, port: b.length, same: a.length - diff.filter(d => d.startsWith('−')).length, diff, dpf };
}
