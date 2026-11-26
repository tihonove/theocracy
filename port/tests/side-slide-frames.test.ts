// Этап 24, кусок Д: выезд боковой панели против кадров эталона. Кадры — stages/24-ui-tails/src/slide_frames.py (новая партия,
// провинция 25, пробел несколько раз, кадры подряд во время выезда; каждый помечен по памяти игры: сдвиг панели cVOSidePanel
// +0x11d32 и ширина окна карты cVOProvinceMap +0x30, одни и те же до и после снимка) — work/24-ui-tails/slide/index.json.
// Сверяется статичная область: полоса панели (640 + сдвиг … 800, 30 … 576) с её содержимым и украшением d2 — 100 %;
// окно карты левее — анимировано (люди, вода) и не сверяется, кроме ширины (по метке памяти = 640 + сдвиг).
// Этап 31, кусок В (замечание валидатора 24): кадр пакета без панели (начало въезда, конец уезда) тоже проверяется — метка
// памяти до / после пакета (въезд: до = 160; уезд: после = 160), «уехала — не возвращается» внутри пакета, и полоса x ≥ 640 —
// окно карты: совпадает с ближайшим кадром покоя без панели (сдвиг 160) не хуже, чем кадры покоя без панели между собой
// (разница между ними — только анимации карты).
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
const MAP_STRIP = strip(0); // полоса x ≥ 640 целиком: без панели — окно карты
const png = (f: string) => { const b = readFileSync(join(DIR, f)); return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };
/** Доля совпавших пикселей полосы x ≥ 640 у двух кадров эталона. */
function sameShare(a: { width: number; rgba: Uint8Array }, b: { width: number; rgba: Uint8Array }): number {
  const r = MAP_STRIP;
  let m = 0;
  for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
    const i = (y * a.width + x) * 4, j = (y * b.width + x) * 4; // число: RGBA
    if (a.rgba[i] === b.rgba[j] && a.rgba[i + 1] === b.rgba[j + 1] && a.rgba[i + 2] === b.rgba[j + 2]) m++;
  }
  return m / (r.w * r.h);
}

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
    const all = shots(), gone = all.filter(x => x.off === 160); // число: путь — кадры покоя без панели
    // порог «окно карты»: кадры покоя без панели между собой (камера та же, разница — анимации карты)
    let base = 1;
    for (let i = 0; i < gone.length; i++) for (let j = i + 1; j < gone.length; j++) base = Math.min(base, sameShare(png(gone[i]!.png), png(gone[j]!.png)));
    expect(gone.length, 'кадров покоя без панели').toBeGreaterThanOrEqual(2);
    let noPanel = 0;
    for (const [n, x] of all.entries()) {
      const ref = png(x.png);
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
        if (hit === null) {
          expect(opening ? x.k === 0 : prev !== undefined, x.png).toBe(true);
          // метка памяти: въезд начинался с 160, уезд кончился на 160 (после пакета)
          expect(opening ? x.before!.off : x.after!.off, `${x.png}: метка памяти`).toBe(160); // число: путь
          // уехала — внутри пакета не возвращается (до этого кадра в уезде панель была на допустимом сдвиге)
          if (!opening) expect(prev, `${x.png}: панель вернулась`).toBeDefined();
          // полоса x ≥ 640 — окно карты: как ближайший кадр покоя без панели (въезд — предыдущий, уезд — следующий)
          const restAt = opening ? all.slice(0, n).reverse().find(y => y.off === 160) : all.slice(n).find(y => y.off === 160); // число: путь
          const share = sameShare(ref, png(restAt!.png));
          out.push(`${x.png}: нет панели — окно карты ${(share * 100).toFixed(2)} % к ${restAt!.png} (порог ${(base * 100).toFixed(2)} %)`);
          expect(share, `${x.png}: полоса x ≥ 640 не окно карты`).toBeGreaterThanOrEqual(base);
          last.set(x.burst, 160); noPanel++; continue; // число: путь
        }
        if (!opening && prev === 160) throw new Error(`${x.png}: панель вернулась посреди уезда (${hit})`); // число: путь
        if (prev !== undefined) expect(opening ? hit <= prev : hit >= prev, `${x.png}: ${prev} → ${hit}`).toBe(true);
        last.set(x.burst, hit);
      }
      expect(hit, `${x.png}: ни один допустимый сдвиг не дал 100 % (${cands.join(',')})`).not.toBeNull();
      if (hit! > 0 && hit! < 160) mid.add(hit!); // число: путь
      if (hit! < 160) dump(`slide-${x.png.replace('.png', '')}`, one); // число: путь
    }
    if (process.env.THEO_SLIDE_LOG) console.log(out.join('\n'));
    expect([...mid].length, out.join('\n')).toBeGreaterThanOrEqual(2); // число: фаз посреди выезда
    expect(noPanel, 'кадры пакетов без панели проверены').toBeGreaterThan(0);
  }, 300_000);
});
