// Этап 109, «зажать Stop» (stages/109-squad-stop/out/research.md): сколько команд отдаёт страница игры. Кнопка мышью — одна, при
// отпускании (FUN_080c6dc0: повтора у Stop / Hold нет 📖). Клавиша — на каждый keydown: X-драйвер оригинала отдаёт каждый KeyPress
// (этап 89 📖), app/main.ts e.repeat не отсеивает; у h — две «трубы» 0x16, кнопка и обработчик карты (этап 69 📖).
import { expect, it } from 'vitest';
import { AppSession, slotPath } from '../src/app/session.ts';
import { panelInputRegions } from '../src/app/panels.ts';
import { saveGame, type Command } from '../src/core/index.ts';
import { keyCodeOf } from '../src/input/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { initEntry } from '../src/lab/catalog.ts';
import { HK69_STATES } from '../states/built/hotkeys-69.ts';
import { click, key, OWN_PROVINCE_AT } from './lib/port-saves.ts';

const FRAME = 83_334; // число: мкс кадра провинции
const HELD = 24, REPEATS = 10; // число: кадров удержания кнопки; событий keydown

it('Stop и Hold: кнопка — одна команда при отпускании; клавиша — на каждый keydown (h — по две)', async () => {
  const files = diskFiles();
  const st = await HK69_STATES.find(b => b.id === 'hk69-hold')!.build(await initEntry.load({ files, work: async () => null, human: () => null }));
  const saves = memoryStore();
  await saves.putMany([[slotPath(0), saveGame(st)]]);
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves);
  const b = app.lay.menu.buttons.find(x => x.id === 'load')!.rect, slot = app.lay.saveLoad.slots[0];
  click(app, { x: b.x + 5, y: b.y + 5 }); await app.settled(); // число: внутри кнопки
  click(app, { x: slot.x + 5, y: slot.y + 5 }); await app.settled(); app.tick(0); // число: внутри слота
  click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0); // число: правая кнопка — вход в 25
  key(app, keyCodeOf(' ', 'Space'), 0);
  for (let i = 0; i < 30; i++) app.tick(FRAME); // число: кадров — боковая панель выехала
  key(app, keyCodeOf('2', 'Digit2'), 0); await app.settled(); app.tick(FRAME); // набор 2 — группа
  expect(app.shell.prov!.selectedMen!.length).toBeGreaterThan(1);
  const sent: string[] = [], r = app.game!.runner, send = r.send.bind(r);
  r.send = (c: Command) => { if (c.type === 'menOrder') sent.push((c as { order: string }).order); return send(c); };
  const take = () => sent.splice(0);
  for (const [id, k, order, perKey] of [['man-stop', 's', 'stop', 1], ['man-holdpos', 'h', 'holdpos', 2]] as const) { // число: команд на нажатие
    const q = panelInputRegions(app.shell.prov!.panels!, app.panelCtx()!, app.panels).find(x => x.id === id)!;
    const p = { x: q.rect.x + 5, y: q.rect.y + 5 }; // число: внутри кнопки
    app.input({ kind: 'move', ...p }); app.tick(FRAME);
    app.input({ kind: 'down', ...p, button: 0 });
    for (let i = 0; i < HELD; i++) app.tick(FRAME);
    expect(take(), `${id}: зажата`).toEqual([]);
    app.input({ kind: 'up', ...p, button: 0 }); app.tick(FRAME); app.tick(FRAME);
    expect(take(), `${id}: отпущена`).toEqual([order]);
    for (let i = 0; i < REPEATS; i++) { app.input({ kind: 'key', code: keyCodeOf(k, `Key${k.toUpperCase()}`), qualifier: 0 }); app.tick(FRAME); }
    app.tick(FRAME);
    expect(take(), `${k}: ${REPEATS} keydown`).toEqual(new Array(REPEATS * perKey).fill(order));
  }
}, 120_000);
