// Ввод, пока окно Load читает подписи слотов из хранилища (e2e flow.spec.ts, под нагрузкой): чтение не должно
// затирать оболочку снимком, снятым до await, — иначе указатель откатывается, фокус на слот не ставится и щелчок теряется.
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { MENU_LOAD } from '../src/app/shell.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore, type FileStore } from '../src/platform/store.ts';
import { click } from './lib/port-saves.ts';

const center = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });

/** Хранилище, чтение которого ждёт, пока его не отпустят. */
function gatedStore(): { store: FileStore; release(): void } {
  const inner = memoryStore();
  let open!: () => void;
  const gate = new Promise<void>(r => { open = r; });
  return { store: { ...inner, get: async p => { await gate; return inner.get(p); } }, release: () => open() };
}

describe('окно Load: ввод во время чтения слотов', () => {
  it('указатель и фокус, полученные во время listSlots, не теряются', async () => {
    const g = gatedStore();
    const app = await AppSession.open(diskFiles(), {}, {}, g.store);
    click(app, center(app.lay.menu.buttons.find(b => b.id === MENU_LOAD)!.rect));
    expect(app.shell.screen).toBe('load');
    await new Promise(r => setTimeout(r, 0)); // listSlots начат и ждёт хранилище
    const p = center(app.lay.saveLoad.slots[3]);
    app.input({ kind: 'move', ...p }); app.tick(0);
    expect(app.shell.buttons.focus).toBe('slot3');
    g.release();
    await app.settled(); app.tick(0);
    expect(app.shell.pointer).toEqual(p);
    expect(app.shell.buttons.focus).toBe('slot3');
    expect(app.shell.slots).toHaveLength(10);
  });
});
