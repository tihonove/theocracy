// Этап 24, доработка (критерий 3): предупреждения, которые кусок Б сверил только по коду, против кадров эталона
// (stages/24-ui-tails/src/warn_frames.py; work/24-ui-tails/warn/<набор>/, манифест out/manifest-warn-frames.sha256):
//   noslave  — warning_noslaveedu (FUN_081b92d0 IncEducationCount): пустая High Moon Pyramid, «▲» Educate при 0 рабов;
//   governor — warning_governor1 (Province_GovernorWarning 0x81d86d0 из cBuilding::UnassignMan): наместник (консоль), Lumberyard №629 (тип Hut), «−» рабов (3(5) → 2(4)).
// Сверяется вся нижняя полоса (0, 0x240, 800×24): 100 % при одном из значений +0x84 («столько кадров та же строка»: памяти в
// этих прогонах нет — перебор 0…MAX_SAME, как диапазон меток в msgbar-frames.test.ts). Кадр без предупреждения (после истечения
// или до действия) — пустая полоса. Сообщение в полосе — только одно (обучение после Load выключено, счётчик −1).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { loadGame } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { msgBarLabFrame } from '../src/app/msgbar-lab.ts';
import { msgBarFiles } from '../src/view/province/index.ts';
import { msgBarEmpty, msgBarPost, paintMsgBar, type MsgBar } from '../src/app/msgbar.ts';
import { AppSession } from '../src/app/session.ts';
import { LOCALE_SDB } from '../src/view/index.ts';
import { gameFile, workDir } from './lib/data.ts';
import { diffArea, dump } from './lib/panel-frames.ts';

const DIR = join(workDir(), '24-ui-tails/warn');
const BAR = { x: 0, y: 0x240, w: 800, h: 24 }; // число: cVOProvMsgBar (0, 0x240), fopanel3.raw 800×24
const MAX_SAME = 100; // число: срок cWarningMsg 1000 при +10 за кадр — 100 кадров показа
/** Кадры набора → ожидаемый ключ (null — полоса без сообщения). */
const SETS: Readonly<Record<string, Readonly<Record<string, string | null>>>> = {
  noslave: { pyr: null, 'noslave-0': 'warning_noslaveedu', 'noslave-1': 'warning_noslaveedu' },
  governor: { hut: null, 'gov-0': null, // «−» каст 0 (её в Lumberyard нет) — UnassignMan не зовётся
    'gov-1': 'warning_governor1', 'gov-2': 'warning_governor1' },
};
const has = (set: string) => existsSync(join(DIR, set, 'run.json'));

describe('предупреждения noslaveedu / governor1 против кадров эталона (warn_frames.py)', () => {
  for (const [set, frames] of Object.entries(SETS)) {
    it.skipIf(!has(set))(`${set}: нижняя полоса 100 % на каждом кадре`, async () => {
      const files = diskFiles();
      const state = loadGame(gameFile('data/campaign/init.dat'));
      const app = await AppSession.open(files);
      await app.res.load([LOCALE_SDB, ...msgBarFiles()]);
      const base = await msgBarLabFrame(files, state, {}, msgBarEmpty()), f = await msgBarLabFrame(files, state, {}, msgBarEmpty());
      const out: string[] = [];
      for (const [name, key] of Object.entries(frames)) {
        const b = readFileSync(join(DIR, set, `${name}.png`));
        const ref = decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
        let hit: number | null = null;
        for (let same = 0; same <= (key ? MAX_SAME : 0); same++) {
          let bar: MsgBar = msgBarEmpty();
          if (key) { bar = msgBarPost(bar, key, 1000); bar = { ...bar, last: bar.msgs[0].id, same }; } // число: срок не влияет на кадр
          f.px.set(base.px);
          paintMsgBar(f, app.res, bar);
          if (diffArea(f, ref, BAR).residual === 0) { hit = same; dump(`warn-${set}-${name}`, f); break; }
        }
        out.push(`${set}/${name}: ${key ?? 'пусто'} ${hit === null ? 'НЕТ' : `+0x84=${hit}`}`);
        expect(hit, `${set}/${name}: полоса не сошлась (${key ?? 'пусто'})`).not.toBeNull();
      }
      if (process.env.THEO_MSGBAR_LOG) console.log(out.join('\n'));
    }, 300_000);
  }
});
