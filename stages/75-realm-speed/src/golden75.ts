// Этап 75, критерий 4: шаг Realm страницы (app/realm-pace.ts) не меняет симуляцию. Сохранения человека (work/human-saves, не
// в git), страница игры (AppSession, classic), шкала 100, N суток:
//   A — без шага (как тесты и прежняя страница): tick(мс_на_сутки) — ровно сутки на такт;
//   B — с шагом (часы бюджета стоят), tick(мс_на_сутки) — тот же путь кода шага, сутки на кусок: .tsg и состояние байт в байт = A;
//   C — с шагом, tick(16 667) — кадры монитора режутся на куски: состояние без полосы сообщений (realm.msgBar, счётчики
//       msgCount провинций) и без счётчика тактов = A. Полоса стареет раз в кадр Realm (Process 0x40, +10 к часам — этап 68): у C кадров на сутки меньше, это
//       время стены, а не правило суток (у оригинала кадров на сутки — сколько успеет машина).
//   node --import ./stages/75-realm-speed/src/alias.ts stages/75-realm-speed/src/golden75.ts [--days 200] [--saves save02,save07]
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { saveGame, type GameState } from '../../../port/src/core/index.ts';
import { AppSession } from '../../../port/src/app/session.ts';
import { PLAY_MODULES, REGISTRY } from '../../../port/src/registry.ts';
import { memoryStore } from '../../../port/src/platform/store.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { muteMusicPlayer } from '../../../port/src/sound/index.ts';

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const DAYS = Number(arg('days', '200')), SAVES = arg('saves', 'save02,save07').split(',');
const HUMAN = `${process.env.HOME}/workspace/theocracy/work/human-saves`;
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }; // число: меню Load и слот 1
const sha = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex').slice(0, 16);
const files = diskFiles();

async function open(save: string, pace: boolean) {
  const app = await AppSession.open(files, PLAY_MODULES, REGISTRY, memoryStore(), muteMusicPlayer(), { mode: 'classic', ...(pace ? { paceClock: () => 0 } : {}) });
  await app.importSave(new Uint8Array(readFileSync(`${HUMAN}/${save}.tsg`)), 0);
  for (const p of [LOAD, SLOT1]) {
    app.input({ kind: 'move', ...p }); app.tick(0); app.input({ kind: 'down', ...p, button: 0 }); app.tick(0); app.input({ kind: 'up', ...p, button: 0 }); app.tick(0);
    await app.settled(); app.tick(0);
  }
  const st = app.game!.state;
  app.game!.runner.send({ type: 'resume' }); app.game!.runner.send({ type: 'speedKey', value: 100 }); app.tick(0); // число: шкала 100
  return { app, st };
}
/** N суток тактами по dt; время заперлось (нападение) — снова пустить (команда resume, как кнопка Pause). Последний кадр — до N. */
function days(app: AppSession, st: GameState, n: number, dt: number): number {
  const r = st.save.game.realm, d0 = r.day;
  let ticks = 0;
  while (r.day - d0 < n) {
    if (st.timer.locks) { app.game!.runner.send({ type: 'resume' }); app.tick(0); }
    const left = n - (r.day - d0), cap = (left - 1) * r.msPerDay * 1000 + (r.msPerDay * 1000 - st.timer.elapsedUs);
    app.tick(Math.min(dt, cap)); ticks++;
    if (app.shell.screen !== 'realm') throw new Error(`экран ${app.shell.screen}`);
  }
  return ticks;
}
/** Состояние без полосы сообщений Realm (realm.msgBar), счётчиков сообщений провинций (msgCount, +0x40aa8) и счётчика тактов. */
const core = (s: GameState) => sha(JSON.stringify({ ...s, tick: 0, save: { ...s.save, game: { ...s.save.game, realm: { ...s.save.game.realm, msgBar: null } } } }, (k, v) => (k === 'msgCount' ? 0 : v)));
/** Пути, где состояния расходятся (первые 12). */
function diff(x: unknown, y: unknown, path = '', out: string[] = []): string[] {
  if (out.length >= 12 || path.endsWith('.msgBar') || path.endsWith('.msgCount') || path === '.tick') return out;
  if (typeof x !== 'object' || x === null || typeof y !== 'object' || y === null) { if (x !== y) out.push(`${path}: ${JSON.stringify(x)?.slice(0, 60)} ≠ ${JSON.stringify(y)?.slice(0, 60)}`); return out; }
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) diff((x as Record<string, unknown>)[k], (y as Record<string, unknown>)[k], `${path}.${k}`, out);
  return out;
}
let bad = 0;
for (const save of SAVES) {
  // по очереди: открыть — прогнать (сессии, открытые разом и прогнанные потом, расходятся и без шага — общее состояние модулей ❓)
  const A = await open(save, false), ta = days(A.app, A.st, DAYS, A.st.save.game.realm.msPerDay * 1000);
  const B = await open(save, true), tb = days(B.app, B.st, DAYS, B.st.save.game.realm.msPerDay * 1000);
  const C = await open(save, true), c0 = C.st.tick, tc = days(C.app, C.st, DAYS, 16667), slices = C.st.tick - c0;
  const h = (x: { st: GameState }) => ({ tsg: sha(saveGame(x.st)), state: sha(JSON.stringify(x.st)), core: core(x.st), day: x.st.save.game.realm.day });
  const a = h(A), b = h(B), c = h(C);
  const okB = a.tsg === b.tsg && a.state === b.state, okC = a.core === c.core;
  if (!okB || !okC) bad++;
  if (!okC || process.argv.includes('--diff')) console.log(diff(A.st, C.st).join('\n'));
  console.log(`${save}, ${DAYS} суток: A ${JSON.stringify(a)} (${ta} тактов); B ${JSON.stringify(b)} (${tb}) ${okB ? '= A' : 'РАСХОДИТСЯ'}; C ${JSON.stringify(c)} (${tc} кадров монитора, тактов ядра ${slices}) ядро ${okC ? '= A' : 'РАСХОДИТСЯ'}, .tsg ${c.tsg === a.tsg ? '= A' : '≠ A (полоса сообщений)'}`);
}
console.log(bad ? `РАСХОЖДЕНИЙ: ${bad}` : 'всё совпадает');
process.exitCode = bad ? 1 : 0;
