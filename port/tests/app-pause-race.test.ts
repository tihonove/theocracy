// Пуск (BackSpace) сразу после выхода из провинции, пока вход ещё грузит файлы (e2e economy-game.spec.ts):
// leaveProvince стоит в очереди после enterProvince, поэтому пуск должен исполниться после него — иначе ядро
// ещё в провинции, resume отвергается («в провинции время Realm заперто»), а выход снова ставит паузу.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { REALM_HOTKEYS } from '../src/app/shell.ts';
import { timerLocked } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { click, key } from './lib/port-saves.ts';

const ESC = 1, ENTER = 0x48; // число: eKeyCode (KeyTableConvert)
const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });

describe('пуск времени сразу после выхода из провинции', () => {
  it('Prophecy → Ok → Escape → BackSpace без ожидания загрузки: в Realm время идёт', async () => {
    const app = await AppSession.open(diskFiles());
    click(app, center(app.lay.menu.buttons.find(b => b.id === 'single')!.rect));
    await app.settled(); // заставка: партия создана (как в браузере — Ok нажимают позже)
    key(app, ENTER); // Ok → провинция 25 (вход ещё грузит файлы)
    expect(app.shell.screen).toBe('game');
    key(app, ESC); // выход в Realm — до конца входа
    expect(app.shell.screen).toBe('realm');
    key(app, REALM_HOTKEYS.pause); // пуск
    await app.settled(); app.tick(0); // такт ядра исполняет посланные команды
    const g = app.game!;
    expect(g.state.screen.kind).toBe('realm');
    expect(timerLocked(g.state.timer)).toBe(false);
    expect(app.log.some(e => e.type === 'unhandled')).toBe(false); // resume не отвергнут
  });
});
