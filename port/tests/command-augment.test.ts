// Расширяемость команд и событий: модуль добавляет свои типы слиянием интерфейсов, ядро не правится.
import { describe, expect, it } from 'vitest';
import { defaultParams, isCommand, loadGame, resolveModules, stepInPlace, type Command, type GameEvent } from '../src/core/index.ts';
import { gameFile } from './lib/data.ts';

declare module '../src/core/command.ts' {
  interface CommandMap { buildRoad: { tribe: number; from: number; to: number } }
  interface EventMap { roadBuilt: { from: number; to: number } }
}

describe('расширение CommandMap / EventMap', () => {
  it('новая команда проходит такт к модулю, модуль шлёт новое событие', () => {
    const m = resolveModules();
    m.realm = {
      ...m.realm, impl: 'roads',
      command: (_s, c, ctx) => {
        if (!isCommand(c, 'buildRoad')) return false;
        ctx.emit({ type: 'roadBuilt', from: c.from, to: c.to });
        return true;
      },
    };
    const cmd: Command = { type: 'buildRoad', tribe: 0, from: 1, to: 2 };
    const ev: GameEvent[] = stepInPlace(loadGame(gameFile('data/campaign/init.dat')), { dtUs: 0, commands: [cmd] }, m, defaultParams());
    expect(ev).toEqual([{ type: 'roadBuilt', from: 1, to: 2 }]);
    expect(isCommand(cmd, 'pause')).toBe(false);
  });
});
