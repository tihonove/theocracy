// Звук и музыка сквозной партии этапа 30 (критерий 3): записи эталона — журнал звуков и журнал CD каждого куска партии
// (play2_oracle.py: сеанс со звуком, --soundlog --cdlog), срезы в git — stages/30-playthrough-2/out/records/<кусок>.sound.log
// (сжатие и ввод сеанса по кадрам — src/slices.py, тем же кодом, что этап 21) и <кусок>.cd.log (как есть).
// Порт: тот же ввод сеанса (клики, клавиши, консоль) по кадрам в AppSession (tests/sound/replay.ts, этап 21) от того же «до»
// (Load before.tsg; c0 — новая партия из меню) → журнал звуков порта → сверка verdict (строго) / looseVerdict (бой, магия).
// Музыка: экраны оболочки порта в этом же прогоне (режим cCDPlayer, события «cat» журнала CD порта) → шаги сверки журнала CD
// (tests/sound/music-replay.ts, этап 22: время шагов и опросов — эталона; дорожки, Rnd, порядок ioctl — порта) строка в строку.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AppSession } from '../../../src/app/session.ts';
import { repoRoot } from '../../../src/platform/node/gamedir.ts';
import { dateToDay } from '../../../src/core/index.ts';
import { menOf } from './control.ts';
import { readSave } from '../../../src/core/save/index.ts';
import { MEN } from '../../../src/sound/table.gen.ts';
import { readRec, replay, type Rec, type Replay } from '../../sound/replay.ts';
import { parseRecord, replay as musicReplay, type ReplayResult } from '../../sound/music-replay.ts';
import { oracleConsole } from '../../sound/console.ts';
import { workDir } from '../../lib/data.ts';

export const REC30 = join(repoRoot, 'stages/30-playthrough-2/out/records');
export const PLAY30_DIR = (chunk: string): string => join(workDir(), '30-playthrough-2/play', chunk);
/** Чья съёмка: срезы в git и записи в work/. По умолчанию — этап 30; этап 49 (та же партия заново) переключает в начале своего
 *  файла теста (`setSoundSource(SOUND49)`; у vitest модуль — на файл). */
export interface SoundSource { rec: string; work: string }
export const SOUND30: SoundSource = { rec: 'stages/30-playthrough-2/out/records', work: '30-playthrough-2/play' };
export const SOUND49: SoundSource = { rec: 'stages/49-playthrough-3/out/records', work: '49-playthrough-3/play' };
let SND = SOUND30;
export function setSoundSource(s: SoundSource): void { SND = s; }
const recDir = (): string => join(repoRoot, SND.rec);
export const playDirOf = (chunk: string): string => join(workDir(), SND.work, chunk);
export const hasRec = (chunk: string, kind: 'sound' | 'cd'): boolean => existsSync(join(recDir(), `${chunk}.${kind}.log`));
export const soundRec = (chunk: string): Rec => readRec(chunk, recDir());

/** Группа сэмпла человека: самая большая группа классов cMan_X с этим сэмплом (как tests/sound/scenarios.test.ts groupOf:
 *  сэмпл внутри группы выбирает игровой ГСЧ). */
export function groupOf(f: string): string {
  let best: readonly string[] = [];
  for (const m of Object.values(MEN)) for (const g of m.groups) if (g.includes(f) && g.length > best.length) best = g;
  return best.length ? `group:${[...new Set(best)].sort().join(',')}` : f;
}

/** Консоль эталона в кусках партии (подмостки, play2_oracle.py): `mannaking`/`man` известных каст — консоль этапа 21;
 *  `man sunpriest 0 1` (c3) — жрец из вехи эталона prespell.tsg (тот же человек: номер, клетка, поля), как play-chain этапа 13;
 *  `date Y M D` (c6) — дата Realm; `missionstat` (c6, c7) — только печать. */
export function playConsole(chunk: string) {
  return (app: AppSession, cmd: string, at: { x: number; y: number }): void => {
    const a = cmd.trim().split(/\s+/), s = app.game!.state;
    if (a[0] === 'missionstat') return;
    if (a[0] === 'date') { s.save.game.realm.day = dateToDay({ year: Number(a[1]), month: Number(a[2]), day: Number(a[3]) }); return; }
    if (a[0] === 'man' && a[1] === 'sunpriest') {
      const pre = readSave(new Uint8Array(readFileSync(join(playDirOf(chunk), 'prespell.tsg'))));
      const home = app.shell.province!;
      const known = new Set(s.save.game.realm.provinces.items[home].men.flatMap(l => menOf(l)).map(m => m.index));
      const fresh = pre.game.realm.provinces.items[home].men.flatMap(l => menOf(l)).filter(m => !known.has(m.index));
      s.save.game.realm.provinces.items[home].men[0].singles.push(...fresh.map(m => structuredClone(m)));
      return;
    }
    oracleConsole(app, cmd, at);
  };
}

/** Дата Realm → мс её первого кадра у эталона (строка «# days» среза, slices.py). */
export function dayStarts(chunk: string): Map<number, number> {
  const t = readFileSync(join(recDir(), `${chunk}.sound.log`), 'utf8');
  const l = /^# days (.*)$/m.exec(t)?.[1] ?? '';
  return new Map(l.split(' ').filter(Boolean).map(x => x.split(':').map(Number) as [number, number]));
}

/** «До» куска для AppSession (слот 0, Load из меню, как --saves эталона); c0 — новая партия. */
export const chunkSave = (chunk: string): string | null => (chunk === 'c0' ? null : `${SND.work}/${chunk}/before.tsg`);

export interface ChunkSound { rec: Rec; r: Replay; app: AppSession; steps: string[] }

/** Прогон куска в AppSession по вводу эталона; шаги музыки — смены режима/флажка CD Tracks порта (журнал CD порта). */
export async function chunkSound(chunk: string): Promise<ChunkSound> {
  const rec = soundRec(chunk);
  const r = await replay(rec, chunkSave(chunk), { console: playConsole(chunk), days: dayStarts(chunk) });
  return { rec, r, app: r.app, steps: stepsOf(r.app) };
}

const MODE_SCREEN = ['menu', 'realm', 'battle', 'province'] as const; // режим cCDPlayer 0…3 → экран с этим режимом (SCREEN_MODE)
/** Шаги для music-replay из журнала CD порта: строки «cat» (режим, флажок) → экран режима или on/off. Режим 4 — стоп. */
export function stepsOf(app: AppSession): string[] {
  const out: string[] = [];
  let on: boolean | null = null, mode = -1;
  for (const l of app.music.log) {
    if (l.ev !== 'cat') continue;
    if (on !== null && l.on !== on) out.push(l.on ? 'on' : 'off');
    on = l.on;
    if (l.cat !== mode && l.cat >= 0 && l.cat < MODE_SCREEN.length) out.push(MODE_SCREEN[l.cat]);
    mode = l.cat;
  }
  return out;
}

/** Журнал CD куска эталона против логики музыки порта на шагах экранов порта. */
export function chunkMusic(chunk: string, steps: string[]): ReplayResult & { oracleSteps: string[] } {
  const r = parseRecord(chunk, readFileSync(join(recDir(), `${chunk}.cd.log`), 'utf8'));
  const oracleSteps = r.steps;
  r.steps.splice(0, r.steps.length, ...steps);
  return { ...musicReplay(r), oracleSteps };
}
