// Этап 69, замечание 36: клавиши g / u против записи эталона (stages/69-hotkeys/src/g_oracle.py →
// work/69-hotkeys/oracle-g/<id>/result.json, сжато — tests/data/oracle-69-g.json; sha256 — stages/69-hotkeys/out/manifest-g.sha256).
// Сценарий записи: состояние g69-* → Load → правой кнопкой в 25 → (1) панель скрыта, как после входа: 1, g; (2) пробел; (3) 1, g;
// (4) 2; (5) u. После каждого шага — командир каждого из людей записи (cMan +0xc; 0 — одиночка или сам командир) ✅.
// Порт проходит те же шаги на тех же состояниях каталога (states/built/group-g.ts) — страница игры (AppSession, модули игры).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AppSession, slotPath } from '../src/app/session.ts';
import { saveGame, startNewGame, type GameState } from '../src/core/index.ts';
import { keyCodeOf } from '../src/input/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { initEntry } from '../src/lab/catalog.ts';
import { G69_STATES, g69Limit, g69Members, g69Singles } from '../states/built/group-g.ts';
import { click, key, OWN_PROVINCE_AT } from './lib/port-saves.ts';

interface Step { name: string; keys: string[]; leader: Record<string, number> }
interface Rec { sets: { set1: number[]; set2: number[] }; entered: boolean; steps: Step[] }
const REC = JSON.parse(readFileSync(new URL('./data/oracle-69-g.json', import.meta.url), 'utf8')) as { states: Record<string, Rec> };

const HOME = 25; // число: Halls of Freedom
const FRAME = 83_334; // число: мкс кадра провинции
const LAMA_LIMIT = 10; // число: LAMADRIVER_INFERIORS по умолчанию (selap.txt) — как в g69-limit
const files = diskFiles();
const src = { files, work: async () => null, human: () => null };
const fresh = async (): Promise<GameState> => startNewGame(await initEntry.load(src));

async function enter(st: GameState): Promise<AppSession> {
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), saveGame(st)]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves);
  const b = app.lay.menu.buttons.find(x => x.id === 'load')!.rect;
  click(app, { x: b.x + 5, y: b.y + 5 }); await app.settled(); // число: внутри кнопки
  click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
  click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0); // правая кнопка — вход в 25
  expect(app.shell).toMatchObject({ screen: 'game', province: HOME });
  return app;
}
/** Имя клавиши записи (xdotool) → eKeyCode порта по месту клавиши. */
const CODE: Record<string, string> = { space: 'Space', g: 'KeyG', u: 'KeyU', '1': 'Digit1', '2': 'Digit2' };
const keyOf = (k: string) => keyCodeOf(k === 'space' ? ' ' : k, CODE[k]!);
/** Командир каждого из `men`: номер, 0 — одиночка или сам командир (как запись: cMan +0xc). */
function leaders(app: AppSession, men: readonly string[]): Record<string, number> {
  const l = app.game!.state.save.game.realm.provinces.items[HOME]!.men[0]!;
  const of = new Map<number, number>();
  for (const g of l.groups) for (const m of g.members) of.set(m.index, g.leader.index);
  return Object.fromEntries(men.map(i => [i, of.get(Number(i)) ?? 0]));
}

describe('g / u против записи эталона (g_oracle.py)', () => {
  it('наборы состояний каталога — те же, что в записи (сохранения записи собраны g_saves.ts из тех же состояний)', async () => {
    const s = await fresh();
    expect(g69Singles(s)).toEqual(REC.states['g69-singles']!.sets);
    expect(g69Members(s)).toMatchObject(REC.states['g69-members']!.sets);
    expect(g69Limit(s, LAMA_LIMIT)).toMatchObject(REC.states['g69-limit']!.sets);
  });

  for (const st of G69_STATES) {
    it(`${st.id}: после каждого шага командиры — как у эталона`, async () => {
      const rec = REC.states[st.id]!;
      expect(rec.entered).toBe(true);
      const app = await enter(st.build(await initEntry.load(src)));
      expect(app.shell.prov!.panels!.side.open).toBe(false); // после входа панель скрыта ✅ (кадр g0-enter)
      for (const step of rec.steps) {
        for (const k of step.keys) { key(app, keyOf(k)); await app.settled(); app.tick(FRAME); }
        expect({ step: step.name, leader: leaders(app, Object.keys(step.leader)) }).toEqual({ step: step.name, leader: step.leader });
      }
    }, 120_000);
  }
});
