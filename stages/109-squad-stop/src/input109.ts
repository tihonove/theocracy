// Этап 109: «зажать» Stop / Hold в порте — сколько команд уходит ядру (AppSession страницы игры, без браузера).
//   node --import ./stages/109-squad-stop/src/alias.ts stages/109-squad-stop/src/input109.ts
// Состояние hk69-hold → Load → вход в 25 → клавиша 2 (группа) → (а) кнопка мыши на Stop / Hold: нажать, 24 кадра провинции, отпустить;
// (б) клавиша s / h: 10 событий keydown подряд (автоповтор: app/main.ts отдаёт игре каждый keydown, e.repeat не смотрит).
import { AppSession, slotPath } from '../../../port/src/app/session.ts';
import { panelInputRegions } from '../../../port/src/app/panels.ts';
import { saveGame, type Command } from '../../../port/src/core/index.ts';
import { keyCodeOf } from '../../../port/src/input/index.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { memoryStore } from '../../../port/src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../../../port/src/registry.ts';
import { initEntry } from '../../../port/src/lab/catalog.ts';
import { HK69_STATES } from '../../../port/states/built/hotkeys-69.ts';
import { click, key, OWN_PROVINCE_AT } from '../../../port/tests/lib/port-saves.ts';

const FRAME = 83_334; // мкс кадра провинции
const files = diskFiles();
const st = await HK69_STATES.find(b => b.id === 'hk69-hold')!.build(await initEntry.load({ files, work: async () => null, human: () => null } as never));
const saves = memoryStore();
await saves.putMany([[slotPath(0), saveGame(st)]]);
const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, saves);
const b = app.lay.menu.buttons.find(x => x.id === 'load')!.rect;
click(app, { x: b.x + 5, y: b.y + 5 }); await app.settled();
click(app, { x: app.lay.saveLoad.slots[0].x + 5, y: app.lay.saveLoad.slots[0].y + 5 }); await app.settled(); app.tick(0);
click(app, OWN_PROVINCE_AT, 2); await app.settled(); app.tick(0);
key(app, keyCodeOf(' ', 'Space'), 0); for (let i = 0; i < 30; i++) app.tick(FRAME); // боковая панель
key(app, keyCodeOf('2', 'Digit2'), 0); await app.settled(); app.tick(FRAME);
const sent: Command[] = [], r = app.game!.runner, send = r.send.bind(r);
r.send = (c: Command) => { sent.push(c); return send(c); };
const count = (what: string) => { console.log(`${what}: ${sent.filter(c => c.type === 'menOrder').map(c => (c as { order: string }).order).join(' ') || 'команд нет'}`); sent.length = 0; };
console.log('экран', app.shell.screen, 'выделено', app.shell.prov!.selectedMen?.length);
for (const [id, k] of [['man-stop', 's'], ['man-holdpos', 'h']] as const) {
  const g = panelInputRegions(app.shell.prov!.panels!, app.panelCtx()!, app.panels);
  const q = g.find(x => x.id === id);
  if (q) {
    const p = { x: q.rect.x + 5, y: q.rect.y + 5 };
    app.input({ kind: 'move', ...p }); app.tick(FRAME);
    app.input({ kind: 'down', ...p, button: 0 });
    for (let i = 0; i < 24; i++) app.tick(FRAME);
    count(`${id}: кнопка зажата 24 кадра, до отпускания`);
    app.input({ kind: 'up', ...p, button: 0 }); app.tick(FRAME); app.tick(FRAME);
    count(`${id}: отпущена`);
  } else console.log(id, 'кнопка не найдена');
  for (let i = 0; i < 10; i++) { app.input({ kind: 'key', code: keyCodeOf(k, `Key${k.toUpperCase()}`), qualifier: 0 }); app.tick(FRAME); }
  app.tick(FRAME); count(`${k}: 10 событий keydown`);
}
