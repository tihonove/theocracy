// Этап 90: письмо державы о войне против эталона — наборы stages/90-power-letter/src/oracle90.py (work/90-power-letter/frames/,
// в git — sha256 в stages/90-power-letter/out/; без них — пропуск). Те же щелчки, клавиши и паузы — на AppSession порта
// (sleep — настоящее время). В каждой точке кадра: открыто ли письмо, сутки Realm; кадр в области окна = кадру эталона, в полосе
// (дата, кнопка Pause) — тоже; звуки (sound.log) — той же чередой; сохранение после — как у эталона.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePng } from '@loaders/node/pngread.ts';
import { AppSession, slotPath } from '../src/app/session.ts';
import { loadGame, type GameState } from '../src/core/index.ts';
import { keyCodeOf } from '../src/input/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import type { originalSound } from '../src/sound/index.ts';
import { LETTER_AT, mutedSettings } from '../src/view/panels/index.ts';
import type { Rect } from '../src/view/index.ts';
import { workDir } from './lib/data.ts';
import { diffArea } from './lib/panel-frames.ts';

const DIR = join(workDir(), '90-power-letter/frames');
const has = (set: string) => existsSync(join(DIR, set, 'run.json'));
const bytes = (p: string) => new Uint8Array(readFileSync(join(DIR, p)));
const BOX: Rect = { ...LETTER_AT, w: 405, h: 258 }; // число: box1.raw
const BAR: Rect = { x: 0, y: 0, w: 800, h: 27 }; // число: верхняя полоса Realm — дата, шкала, Pause
const TICK_US = 40_000; // число: шаг «sleep» — 25 кадров в секунду
const STOP_US = 12_000_000; // число: 12 с — процесс эталона стоял (набор fast), следующий кадр — 10 суток
const DAY0 = 518061; // число: сутки кануна (work/11-ai/scenarios/declare-war/t00.tsg)
const KEYS: Record<string, string> = { Return: 'Enter', BackSpace: 'Backspace', space: ' ' };

/** Точка кадра: письмо державы N | окно миссии | ничего; сутки. */
type Shot = [win: number | 'mission' | null, day: number];
const L = (n: number): Shot => [n, DAY0];
const OPEN_KEYS = ['Escape', 'space', 'BackSpace', 'Tab', 'd', 'l', 'i', 'p', 'o', 'F1'];
const simple: Record<string, Shot> = { realm: [null, DAY0], letter: L(2), after: [null, DAY0 + 1] };
const SETS: Record<string, Record<string, Shot>> = {
  war: { ...simple, 'letter-4s': L(2), ...Object.fromEntries([...OPEN_KEYS.map(k => `key-${k}`), 'click-map', 'rclick-window', 'rclick-map', 'click-pause'].map(k => [k, L(2)])), 'after-4s': [null, DAY0 + 1], saved: [null, DAY0 + 1], resumed: [null, -1] }, // число: −1 — сутки не сверяются (время идёт)
  ok: { ...simple, 'ok-hover': L(2), 'ok-down': L(2), 'ok-cancel': L(2) },
  allied: simple, friendly: simple, hostile: simple,
  province: { realm: [null, DAY0], province: [null, DAY0], back: [null, DAY0], 'back-6s': [null, DAY0], letter: L(2), after: [null, DAY0 + 1] },
  fast: { realm: [null, DAY0], letter: L(2), after: [null, DAY0 + 10], 'after-2s': [null, DAY0 + 10] }, // число: 10 суток одного кадра
  queue: { realm: [null, DAY0], mission: ['mission', DAY0], letter1: L(2), letter2: L(4), letter3: L(5), after: [null, DAY0 + 1] },
};

interface Got { shots: Record<string, Shot>; box: Record<string, number>; bar: Record<string, number>; saved?: GameState; sounds: string[] }
async function replay(set: string): Promise<Got> {
  const run = JSON.parse(readFileSync(join(DIR, set, 'run.json'), 'utf8')) as { lines: string[] };
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), bytes(`${set}/in.tsg`)]]);
  const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, saves);
  const snd = app.sound as ReturnType<typeof originalSound>;
  const g: Got = { shots: {}, box: {}, bar: {}, sounds: [] };
  const wait = async (sec: number) => { await app.settled(); for (let t = 0; t < sec * 1e6; t += TICK_US) app.tick(TICK_US); await app.settled(); }; // число: мкс в секунде
  for (const line of run.lines) {
    const [cmd, ...a] = line.split(' '), x = +a[0], y = +a[1], button = cmd === 'rclick' ? 2 : 0; // число: кнопки мыши
    if (cmd === 'move') app.input({ kind: 'move', x, y });
    else if (cmd === 'click' || cmd === 'rclick') {
      app.input({ kind: 'move', x, y }); app.tick(TICK_US);
      app.input({ kind: 'down', x, y, button }); app.tick(TICK_US);
      app.input({ kind: 'up', x, y, button });
    } else if (cmd === 'down' || cmd === 'up') app.input({ kind: cmd, ...app.shell.pointer, button: 0 });
    else if (cmd === 'key') {
      const code = keyCodeOf(KEYS[a[0]] ?? a[0]);
      app.input({ kind: 'key', code, qualifier: 0 }); app.tick(TICK_US); app.input({ kind: 'keyup', code });
    } else if (cmd === 'mark' && a[0] === 'SIGSTOP') app.tick(STOP_US);
    else if (cmd === 'sleep') await wait(x);
    else if (cmd === 'wait_log') {
      await wait(1); // число: с — экран сменился
      if (line.includes('save/save01')) g.saved = structuredClone(app.game!.state);
    } else if (cmd === 'shot') {
      const n = a[0], ref = decodePng(bytes(`${set}/${n}.png`)), f = app.render();
      const l = app.shell.realmPanels?.letter;
      const win = l ? l.tribe : app.missionWins.info ? 'mission' : null;
      g.shots[n] = [win, SETS[set]![n]![1] < 0 ? -1 : app.game!.state.save.game.realm.day]; // число: −1 — не сверяется
      if (l) { g.box[n] = diffArea(f, ref, BOX).residual; g.bar[n] = diffArea(f, ref, BAR).residual; }
    }
    app.tick(TICK_US);
    if (app.game && app.game.state.settings === null) app.game.state.settings = mutedSettings(app.game.state.save.game.settings51); // эталон снят с --mute (trade-replay.ts)
  }
  g.sounds = snd.log.filter(e => e.ev === 'play').map(e => e.file.split('/').pop()!);
  return g;
}
const zero = (r: Record<string, number>) => Object.fromEntries(Object.keys(r).map(k => [k, 0]));
/** Звуки эталона: play по порядку. */
const oracleSounds = (set: string): string[] => [...readFileSync(join(DIR, set, 'sound.log'), 'utf8').matchAll(/^f=\d+ .*ev=play .*file=\S*\/(\S+)/gm)].map(m => m[1]!);
/** message1 эталон пишет дважды — левый и правый каналы; порт — одной строкой. */
const dedupe = (s: string[]) => s.filter((x, i) => x !== 'message1.wav' || s[i - 1] !== x);

describe('письмо державы против эталона', () => {
  for (const [set, shots] of Object.entries(SETS)) {
    it.skipIf(!has(set))(`${set}: окно, сутки, кадр окна и полосы, звуки, сохранение`, async () => {
      const g = await replay(set);
      expect(g.shots).toEqual(shots);
      expect(g.box).toEqual(zero(g.box));
      expect(g.bar).toEqual(zero(g.bar));
      expect(dedupe(g.sounds)).toEqual(dedupe(oracleSounds(set)));
      if (existsSync(join(DIR, set, 'save/after.tsg'))) {
        const o = loadGame(bytes(`${set}/save/after.tsg`)).save.game, p = g.saved!.save.game;
        expect(p.realm.day).toBe(o.realm.day);
        expect(p.realm.provinces.items.map(x => [x.owner, x.unk40a30])).toEqual(o.realm.provinces.items.map(x => [x.owner, x.unk40a30])); // обзор провинций — этап 94
        expect(p.tribes.map(t => [t.relation, t.modification])).toEqual(o.tribes.map(t => [t.relation, t.modification]));
        expect(p.empireAI.map(e => e && [e.state, e.provinces.map(q => q.army)])).toEqual(o.empireAI.map(e => e && [e.state, e.provinces.map(q => q.army)]));
      }
    }, 300_000); // число: мс
  }
});
