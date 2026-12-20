// Этап 81 (замечание 52): кнопка боя против записи эталона (stages/81-feedback-18/src/oracle81.py, out/research.md §2).
// Сжатая запись — tests/data/oracle-81-battle.json (в git): трасса памяти игры по кадрам — общий счётчик кадров libmvos
// Frame_Counter (fc), кадр провинции (pf), счётчик кнопки +0x100 (cnt), кнопка в дереве (tree), место +0xf8/+0xfc, камера.
// Кадры эталона (PNG) — work/81-feedback-18/oracle/<заход>/ (не в git, манифест out/manifest-oracle.sha256): есть на диске —
// проверяется место картинки до пикселя и мигание; нет — эти проверки пропускаются.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePng } from '@loaders/node/pngread.ts';
import { AppSession } from '../src/app/session.ts';
import { BATTLE_FRAMES } from '../src/app/battle-button.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { memoryStore } from '../src/platform/store.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { BATTLE_BUTTON } from '../src/view/province/index.ts';
import { workDir } from './lib/data.ts';

type Row = [fc: number, pf: number, cnt: number, tree: number, px: number, py: number, vx: number, vy: number];
interface Shot { name: string; before: Row; after: Row; visible: boolean | null; top: boolean | null }
interface Run { events: { tag: string; snap: Row; at?: number[] }[]; shots: Shot[]; rows: Row[]; error: string | null }
const DIGEST = JSON.parse(readFileSync(new URL('./data/oracle-81-battle.json', import.meta.url), 'utf8')) as { runs: Record<string, Run> };
const runs = Object.entries(DIGEST.runs);
const dir = (mode: string) => join(workDir(), '81-feedback-18/oracle', mode);
const OLD = { x: 610, y: 2 }; // число: прежнее место порта (этап 69) — верхняя полоса
const BLINK_PERIOD = 5, BLINK_ON = 3; // число: FUN_080c17e0 — VM_GetFrameCounter() % 5 < 3
/** Кадры с кнопкой в дереве при идущей провинции: за снимок Frame_Counter ушёл не дальше кадра провинции (окно итогов боя
 *  «Victory» останавливает провинцию — fc идёт, кадр провинции нет; кадр при остановленной игре — оба стоят). */
const live = (r: Run): Shot[] => r.shots.filter(s => s.before[3] && s.after[3] && s.visible !== null
  && (s.after[0] - s.before[0]) - (s.after[1] - s.before[1]) <= 2); // число: fc и pf читаются не в один миг

describe('кнопка боя против эталона (этап 81)', () => {
  it('запись есть: заходы battle, keys, freeze; ошибки — только после замеров (консоль killtribe в конце)', () => {
    expect(Object.keys(DIGEST.runs).sort()).toEqual(['battle', 'freeze', 'keys']);
    for (const [m, r] of runs) { // ошибка допустима только после всех замеров (консоль killtribe в конце захода keys)
      if (r.error) expect(r.events.map(e => e.tag), `${m}: ${r.error}`).toContain(m === 'keys' ? 'click-after' : 'appeared');
    }
  });

  it('счётчик: удар по своему — +0x100 := 100 (FUN_080c1860), −1 за кадр (Process 0x40, FUN_080c1820), стоит, пока стоит провинция', () => {
    expect(BATTLE_FRAMES).toBe(100); // число: FUN_080c1860
    for (const [m, r] of runs) {
      let resets = 0, steps = 0;
      for (let k = 1; k < r.rows.length; k++) {
        const a = r.rows[k - 1], b = r.rows[k];
        if (b[3]) expect(b[2], `${m}: в дереве — счётчик ≠ 0`).toBeGreaterThanOrEqual(0);
        if (b[2] > a[2]) { resets++; expect(b[2] - (b[1] - a[1]), `${m}: удар — 100`).toBeLessThanOrEqual(100); expect(b[2]).toBeGreaterThan(90); } // число: сброс к 100 (между снимками трассы — 0…1 кадр)
        else if (b[2] < a[2]) { steps++; expect(a[2] - b[2], `${m}: не больше 1 за кадр (${JSON.stringify([a, b])})`).toBeLessThanOrEqual(b[0] - a[0] + 1); }
      }
      // отрезки отсчёта (между ударами, провинция идёт): убыль счётчика = числу кадров провинции (±1 — снимок трассы между полями)
      let seg = 0;
      for (let k = 1; k <= r.rows.length; k++) {
        const end = k === r.rows.length || r.rows[k][2] >= r.rows[k - 1][2]; // удар (сброс к 100, в т. ч. 100 → 100) — конец отрезка
        if (!end) continue;
        const a = r.rows[seg], b = r.rows[k - 1];
        if (a[3] && b[3] && b[1] - a[1] > 3) expect(Math.abs((a[2] - b[2]) - (b[1] - a[1])), `${m}: отрезок ${JSON.stringify([a, b])}`).toBeLessThanOrEqual(1); // число: кадров
        seg = k;
      }
      // окно итогов боя («Victory») останавливает провинцию — кадр провинции стоит, Frame_Counter идёт, счётчик кнопки стоит
      const last = r.rows.at(-1)!, frozen = r.rows.filter(x => x[1] === last[1]);
      if (frozen.length > 1 && last[0] - frozen[0][0] > 10) expect(new Set(frozen.map(x => x[2])).size, `${m}: провинция стоит — счётчик стоит`).toBe(1); // число: кадров fc
      expect(resets, m).toBeGreaterThan(0);
      expect(steps, m).toBeGreaterThan(5); // число: несколько кадров отсчёта
    }
  });

  it('Frame_Counter в провинции идёт вместе с кадром провинции (fc − pf постоянно) — мигание по кадрам провинции того же периода', () => {
    for (const [m, r] of runs) {
      const d = new Set(r.rows.filter(x => x[3]).map(x => x[0] - x[1]));
      expect(d.size, `${m}: ${[...d]}`).toBeLessThanOrEqual(2); // число: fc и pf меняются не в один миг — разница d или d + 1
      if (d.size === 2) expect(Math.abs([...d][0] - [...d][1])).toBe(1);
    }
  });

  it('w и щелчок по кнопке — камера к месту боя (FUN_081e74d0): уехала стрелкой — вернулась ближе к месту', () => {
    const k = DIGEST.runs.keys;
    expect(k).toBeTruthy();
    const ev = (t: string) => k.events.find(e => e.tag === t)!.snap;
    for (const [a, b] of [['w-before', 'w-after'], ['click-before', 'click-after']] as const) {
      const s0 = ev(a), s1 = ev(b);
      expect(s0[3], `${a}: кнопка в дереве`).toBe(1);
      expect(s1[6], `${b}: камера сдвинулась вправо (обратно)`).toBeGreaterThan(s0[6]);
    }
    expect(k.events.find(e => e.tag === 'click-after')!.at).toEqual([BATTLE_BUTTON.x + 12, BATTLE_BUTTON.y + 8]); // число: середина картинки 25×17
  });

  it('мигание (заход freeze — кадр при остановленной игре, один Frame_Counter): видна ⇔ (fc − 1) % 5 < 3 — период 5, 3 кадра из 5', () => {
    const f = DIGEST.runs.freeze;
    expect(f).toBeTruthy();
    const shots = live(f).filter(s => s.before[0] === s.after[0]);
    expect(shots.length).toBeGreaterThan(40); // число: кадров серии
    const byPhase = new Map<number, Set<boolean>>();
    for (const s of shots) {
      const fc = s.before[0], on = (fc - 1) % BLINK_PERIOD < BLINK_ON; // кадр на экране нарисован при прошлом значении (fc растёт после Paint)
      expect(s.visible, `${s.name}: fc ${fc}`).toBe(on);
      byPhase.set(fc % BLINK_PERIOD, (byPhase.get(fc % BLINK_PERIOD) ?? new Set()).add(s.visible!));
    }
    expect(byPhase.size, 'все фазы встретились').toBe(BLINK_PERIOD);
    // остальные заходы (кадр за 2–7 fc): видимые и невидимые чередуются; на верхней полосе кнопки нет ни в одном кадре
    for (const [m, r] of runs) {
      const l = live(r);
      if (l.length > 3) expect(new Set(l.map(s => s.visible)).size, m).toBe(2); // число: серия
      for (const s of l) expect(s.top, `${m}/${s.name}: верхняя полоса не тронута`).toBe(false);
    }
  });

  const havePng = runs.some(([m, r]) => r.shots.some(s => existsSync(join(dir(m), `${s.name}.png`))));
  it.skipIf(!havePng)('кадры эталона: кнопка — ровно battle0.raw в (610, 578) до пикселя (= картинка порта), на верхней полосе — никогда', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY, memoryStore());
    await app.res.load([BATTLE_BUTTON.img]);
    const im = app.res.image(BATTLE_BUTTON.img);
    let seen = 0;
    for (const [m, r] of runs) for (const s of r.shots) {
      const f = join(dir(m), `${s.name}.png`);
      if (!live(r).includes(s) && !(s.visible === false)) continue; // окно итогов поверх — не про кнопку
      if (!existsSync(f)) continue;
      const p = decodePng(new Uint8Array(readFileSync(f)));
      const bad = (x0: number, y0: number) => {
        let n = 0;
        for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) {
          const i = ((y0 + y) * p.width + x0 + x) * 4;
          const c = (Math.round(p.rgba[i] * 31 / 255) << 11) | (Math.round(p.rgba[i + 1] * 63 / 255) << 5) | Math.round(p.rgba[i + 2] * 31 / 255); // число: RGB888 эталона → 565
          if (c !== im.pal[im.pixels[y * im.width + x]]) n++;
        }
        return n;
      };
      const on = bad(BATTLE_BUTTON.x, BATTLE_BUTTON.y) === 0;
      expect(bad(OLD.x, OLD.y), `${m}/${s.name}: верхняя полоса`).toBeGreaterThan(0);
      if (on) seen++;
      expect(on, `${m}/${s.name}: пиксели = сжатая запись`).toBe(!!s.visible && live(r).includes(s));
    }
    expect(seen).toBeGreaterThan(0);
  }, 120_000);
});
