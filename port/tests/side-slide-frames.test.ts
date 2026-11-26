// Этап 24, кусок Д: выезд боковой панели против кадров эталона. Кадры — stages/24-ui-tails/src/slide_frames.py (новая партия,
// провинция 25, пробел несколько раз, кадры подряд во время выезда; каждый помечен по памяти игры: сдвиг панели cVOSidePanel
// +0x11d32 и ширина окна карты cVOProvinceMap +0x30, одни и те же до и после снимка) — work/24-ui-tails/slide/index.json.
// Сверяется статичная область: полоса панели (640 + сдвиг … 800, 30 … 576) с её содержимым и украшением d2 — 100 %;
// окно карты левее — анимировано (люди, вода) и не сверяется, кроме ширины (по метке памяти = 640 + сдвиг).
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { loadGame } from '../src/core/index.ts';
import { panelLabFrame } from '../src/app/panel-lab.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { gameFile, workDir } from './lib/data.ts';
import { diffArea, dump } from './lib/panel-frames.ts';
import { slidePhases } from '../src/app/side-slide-lab.ts';

const DIR = join(workDir(), '24-ui-tails/slide');
const RECREATE = 'python3 -I stages/24-ui-tails/src/slide_frames.py shoot  (из корня репозитория; эталон под блокировкой)';
interface Mem { pf: number; off: number; w: number; mapExtra: number; anim: number }
/** Кадр в покое — с меткой памяти (off, w …); кадр пакета во время выезда — без метки (before/after — до и после пакета). */
interface Shot extends Partial<Mem> { png: string; burst?: number; k?: number; before?: Mem; after?: Mem }

function shots(): Shot[] {
  const p = join(DIR, 'index.json');
  if (!existsSync(p)) throw new Error(`Нет кадров эталона ${p}. Пересоздать: ${RECREATE}`);
  return JSON.parse(readFileSync(p, 'utf8')) as Shot[];
}

/** Допустимые по коду сдвиги (cVOSidePanel::vslot2 0x080fd1e0): въезд 160 − 15k, уезд 15k, оба — до упора. */
const LEGAL = [...new Set([...slidePhases(false), ...slidePhases(true)].map(p => p.off))].sort((a, b) => a - b);
const strip = (off: number) => ({ x: 640 + off, y: 30, w: 160 - off, h: 546 }); // число: полоса панели (0x280 + сдвиг, 0x1e, 0xa0 − сдвиг, 0x222)

describe('выезд боковой панели против кадров эталона (slide_frames.py)', () => {
  it('метки кадров в покое: окно карты = 640 + сдвиг панели (+0x7e = +0x11d32), сдвиг 0 или 160', () => {
    const rest = shots().filter(x => x.off !== undefined);
    expect(rest.length).toBeGreaterThanOrEqual(2);
    for (const x of rest) {
      expect(x.w, x.png).toBe(640 + x.off!); // число: окно с панелью 0x280
      expect(x.mapExtra, x.png).toBe(x.off);
      expect([0, 160]).toContain(x.off); // число: путь 160
    }
  });

  it('полоса панели — 100 % при одном из допустимых сдвигов в каждом кадре; посреди выезда — не меньше 2 разных сдвигов', async () => {
    const state = loadGame(gameFile('data/campaign/init.dat'));
    const files = diskFiles();
    const frames = new Map<number, Uint16Array>();
    for (const off of LEGAL) frames.set(off, (await panelLabFrame(files, 'panel-side', state, off === 0 ? {} : { slide: off })).px.slice());
    const one = await panelLabFrame(files, 'panel-side', state, {});
    const mid = new Set<number>(), out: string[] = [], last = new Map<number, number>();
    for (const x of shots()) {
      const b = readFileSync(join(DIR, x.png));
      const ref = decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
      const cands = x.off !== undefined ? [x.off] : LEGAL;
      let hit: number | null = null;
      for (const off of cands) {
        if (off >= 160) { // число: панель уехала — полосы нет; окно карты во весь экран (не сверяется: анимации)
          if (x.off === 160) hit = off; // число: путь
          continue;
        }
        one.px.set(frames.get(off)!);
        if (diffArea(one, ref, strip(off)).residual === 0) { hit = off; break; }
      }
      out.push(`${x.png}: ${hit}`);
      if (x.burst !== undefined) {
        // пакет: сдвиги по кадрам монотонны по направлению (въезд — убывают, уезд — растут); «нет совпадения» — только пока
        // панель ещё не показалась (первый кадр въезда) или уже уехала (конец уезда) — там полоса = окно карты (анимации)
        const opening = x.before!.off === 160, prev = last.get(x.burst); // число: путь
        if (hit === null) { expect(opening ? x.k === 0 : prev !== undefined, x.png).toBe(true); last.set(x.burst, 160); continue; } // число: путь
        if (prev !== undefined) expect(opening ? hit <= prev : hit >= prev, `${x.png}: ${prev} → ${hit}`).toBe(true);
        last.set(x.burst, hit);
      }
      expect(hit, `${x.png}: ни один допустимый сдвиг не дал 100 % (${cands.join(',')})`).not.toBeNull();
      if (hit! > 0 && hit! < 160) mid.add(hit!); // число: путь
      if (hit! < 160) dump(`slide-${x.png.replace('.png', '')}`, one); // число: путь
    }
    if (process.env.THEO_SLIDE_LOG) console.log(out.join('\n'));
    expect([...mid].length, out.join('\n')).toBeGreaterThanOrEqual(2); // число: фаз посреди выезда
  }, 300_000);
});
