// Этап 31, кусок В (критерии 10, 11): предупреждения наместника и «нет рабов для обучения» — сквозным прогоном сценария эталона в
// сеансе порта. AppSession получает те же действия, что эталон (строки сценария из run.json: Load слота 0 с тем же сохранением,
// вход в провинцию правым щелчком, консоль, подход к постройке, щелчки по тем же точкам; паузы — кадрами провинции), сообщение в
// полосу ставит сам сеанс (условия app/warnings.ts, команды панелей → такт ядра), и на каждом `shot` нижняя полоса кадра сеанса
// (0, 0x240, 800×24) сверяется с кадром эталона — 100 %. Консоль разработчика эталона (`man governor 0 1` — обход этапа 0, у
// игры её нет) тест исполняет правкой состояния: новый наместник-одиночка игрока (как консоль: новый человек касты).
// Наборы: work/24-ui-tails/warn/{noslave,governor} (stages/24-ui-tails/src/warn_frames.py), work/31-ui-tails-2/tails/governor2
// (stages/31-ui-tails-2/src/tails_frames.py; дворец улучшен правкой сохранения — tests/tails-saves.test.ts).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { AppSession, slotPath } from '../src/app/session.ts';
import { msgBarShown } from '../src/app/msgbar.ts';
import { manIndexAllocator } from '../src/core/index.ts';
import { C } from '../src/economy/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { workDir } from './lib/data.ts';
import { replayLines } from './lib/oracle-replay.ts';
import { diffArea, dump } from './lib/panel-frames.ts';

const BAR = { x: 0, y: 0x240, w: 800, h: 24 }; // число: cVOProvMsgBar (0, 0x240), fopanel3.raw 800×24
const SIDE = { x: 640, y: 30, w: 160, h: 546 }; // число: боковая панель (0x280, 0x1e, 0xa0, 0x222) — для сведения
interface Set { dir: string; /** кадр → ключ полосы сеанса в момент кадра (null — без сообщения) */ want: Record<string, string | null> }
const SETS: Record<string, Set> = {
  noslave: { dir: '24-ui-tails/warn/noslave', want: { enter: null, pyr: null, 'noslave-0': 'warning_noslaveedu', 'noslave-1': 'warning_noslaveedu' } },
  governor: { dir: '24-ui-tails/warn/governor', want: { enter: null, hut: null, 'gov-0': null, 'gov-1': 'warning_governor1', 'gov-2': 'warning_governor1' } },
  governor2: { dir: '31-ui-tails-2/tails/governor2', want: { enter: null, barrack: null, 'gov2-0': 'warning_governor2', 'gov2-1': null } }, // gov2-1: срок 1000 истёк (часы 33300 > 33260)
};
const provFrameOf = (app: AppSession) => (app.game?.state.screen.kind === 'province' ? app.game.state.screen.frames : null);
const has = (s: Set) => existsSync(join(workDir(), s.dir, 'run.json'));

/** Консоль эталона `man <каста> <племя> <n>` — только наместник (что нужно сценариям): n новых одиночек касты Governor. */
function consoleMan(app: AppSession, cmd: string): void {
  const m = /^man governor (\d+) (\d+)$/.exec(cmd);
  if (!m) throw new Error(`консоль: не поддержано «${cmd}»`);
  const s = app.game!.state.save, p = s.game.realm.provinces.items[app.shell.province!]!, tribe = Number(m[1]);
  const l = p.men[tribe]!, like = l.singles.find(x => x.casteField === C.Slave)!, next = manIndexAllocator(s);
  for (let i = 0; i < Number(m[2]); i++) {
    const g = structuredClone(like);
    g.caste = g.casteField = C.Governor; delete g.workBuilding; g.building = 0; g.index = next();
    l.singles.push(g);
  }
}

describe('предупреждения наместника и noslaveedu — сценарий эталона в сеансе порта (warn_frames.py, tails_frames.py)', () => {
  for (const [name, set] of Object.entries(SETS)) {
    it.skipIf(!has(set))(`${name}: сообщение ставит сеанс, нижняя полоса = эталон 100 % на каждом кадре`, async () => {
      const dir = join(workDir(), set.dir);
      const run = JSON.parse(readFileSync(join(dir, 'run.json'), 'utf8')) as { save: string; lines: string[]; marks?: Record<string, number> };
      const saves = memoryStore();
      await saves.putMany([[slotPath(0), new Uint8Array(readFileSync(join(workDir(), run.save.replace(/^work\//, ''))))]]);
      const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, saves);
      const out: string[] = [], seen = new Set<string>();
      await replayLines(app, run.lines, {
        marks: run.marks,
        onConsole: cmd => consoleMan(app, cmd),
        onShot: shot => {
          if (!(shot in set.want)) throw new Error(`кадр ${shot} не описан`);
          seen.add(shot);
          const f = app.render();
          dump(`warn-session-${name}-${shot}`, f);
          const b = readFileSync(join(dir, `${shot}.png`));
          const ref = decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
          const bar = diffArea(f, ref, BAR), side = diffArea(f, ref, SIDE);
          const sh = msgBarShown(app.msgBar), key = sh && 'msg' in sh ? sh.msg.key : null;
          if (process.env.THEO_WARN_DEBUG) console.log('DBG', shot, provFrameOf(app), JSON.stringify({ ...app.msgBar, msgs: app.msgBar.msgs.map(m => m.key) }));
          out.push(`${name}/${shot}: полоса ${bar.matched}/${bar.total}, ключ ${key}, панель — остаток ${side.residual}`);
          expect(key, `${name}/${shot}: сообщение сеанса`).toBe(set.want[shot]);
          expect(bar.residual, `${name}/${shot}: полоса ${JSON.stringify(bar.box)}`).toBe(0);
        },
      });
      console.log(out.join('\n'));
      expect([...seen].sort()).toEqual(Object.keys(set.want).sort());
    }, 300_000);
  }
});
