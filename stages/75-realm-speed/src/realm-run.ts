// Этап 75: Realm сохранения в Node через AppSession (как страница /play.html, без браузера) — такт dt мкс на шкале времени,
// что останавливает время и сколько суток идёт на такт.
//   node --import ./stages/75-realm-speed/src/alias.ts stages/75-realm-speed/src/realm-run.ts [--save save02.tsg] [--scale 100]
//        [--dt 16667] [--ticks 600] [--resume 1] [--pace 1]   (--resume 1: после запирания времени — снова клавиша шкалы;
//        --pace 1: шаг страницы этапа 75 — такты по границам суток с бюджетом по performance.now, как main.ts)
import { readFileSync } from 'node:fs';
import { AppSession } from '../../../port/src/app/session.ts';
import { PLAY_MODULES, REGISTRY } from '../../../port/src/registry.ts';
import { memoryStore } from '../../../port/src/platform/store.ts';
import { diskFiles } from '../../../port/src/platform/node/disk.ts';
import { muteMusicPlayer } from '../../../port/src/sound/index.ts';

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const HUMAN = `${process.env.HOME}/workspace/theocracy/work/human-saves`;
const SAVE = arg('save', 'save02.tsg'), SCALE = Number(arg('scale', '100')), DT = Number(arg('dt', '16667')), TICKS = Number(arg('ticks', '600'));
const RESUME = arg('resume', '0') === '1', PACE = arg('pace', '0') === '1';
const LOAD = { x: 43, y: 291 }, SLOT1 = { x: 400, y: 156 }; // число: меню Load и слот 1 (как tests/feedback-37.test.ts)

const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, memoryStore(), muteMusicPlayer(), { mode: 'classic', ...(PACE ? { paceClock: () => performance.now() } : {}) });
await app.importSave(new Uint8Array(readFileSync(`${HUMAN}/${SAVE}`)), 0);
for (const p of [LOAD, SLOT1]) {
  app.input({ kind: 'move', ...p }); app.tick(0);
  app.input({ kind: 'down', ...p, button: 0 }); app.tick(0);
  app.input({ kind: 'up', ...p, button: 0 }); app.tick(0);
  await app.settled(); app.tick(0);
}
if (app.shell.screen !== 'realm') throw new Error(`не Realm: ${app.shell.screen}`);
const st = app.game!.state, realm = st.save.game.realm;
app.game!.runner.send({ type: 'speedKey', value: SCALE }); app.tick(0);
const d0 = realm.day, hist: Record<number, number> = {};
let lockedTicks = 0, wasLocked = false, from = app.log.length, ms = 0;
for (let k = 0; k < TICKS; k++) {
  const day = realm.day, t = performance.now();
  app.tick(DT);
  ms += performance.now() - t;
  hist[realm.day - day] = (hist[realm.day - day] ?? 0) + 1;
  const locked = st.timer.locks !== 0;
  if (locked) lockedTicks++;
  if (locked && !wasLocked) {
    const ev = app.log.slice(from).filter(e => !['days', 'realmMsgAge'].includes((e as { type: string }).type));
    console.log(`такт ${k}, сутки +${realm.day - d0}: время заперто (locks ${st.timer.locks}); события: ${JSON.stringify(ev).slice(0, 1500)}`);
    if (RESUME) { app.game!.runner.send({ type: 'speedKey', value: SCALE }); }
  }
  wasLocked = locked && !RESUME;
  from = app.log.length;
}
const sec = TICKS * DT / 1e6;
console.log(`${PACE ? 'шаг этапа 75, ' : ''}${SAVE} шкала ${SCALE} (${realm.msPerDay} мс/сутки), такт ${DT} мкс × ${TICKS} = ${sec.toFixed(2)} с игры: суток ${realm.day - d0} (${((realm.day - d0) / sec).toFixed(1)}/с), тактов с запертым временем ${lockedTicks}, суток за такт ${JSON.stringify(hist)}, такт ${(ms / TICKS).toFixed(2)} мс в среднем`);
