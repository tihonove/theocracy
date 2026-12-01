// Этап 40, кусок Б (критерии 11, 15) против живого эталона: stages/40-shell-tails-3/src/m_realmhelp.py →
// work/40-shell-tails-3/realm-help/ (манифест stages/40-shell-tails-3/out/manifest-part-b.sha256).
// 1) Строка +0x78 полосы Realm (сам cRealm) из памяти по сетке 50 × 37 точек (шаг 16) в каждой сцене — против строки полосы
//    приложения порта в той же точке (то же сохранение, те же действия мышью).
// 2) Кадры в выбранных точках: нижняя полоса (0, 0x240, 800×24) — 100 %; весь кадр, кроме курсора, — 100 % (подсветка провинции
//    под курсором, окна).
// 3) Кадр c1/cmd.png этапа 13 (окно команды над подсвеченной провинцией 32, «Attack» в полосе) — весь, кроме курсора.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { frameToRgba, type Frame } from '../src/view/index.ts';
import { loadedApp, png, RECREATE_RH, RH, t3Do } from './lib/tails3-realm.ts';
import { workDir } from './lib/data.ts';
import type { AppSession } from '../src/app/session.ts';

interface Scene { scene: string; save: string; acts: string[]; points: [number, number, string | null, number][] }
interface Mark { help: string | null; helpT: number; same: number; msgs: number }
interface Shot { png: string; scene: string; tag: string; at: [number, number]; before: Mark; after: Mark }
const SCENES = ['c1-map', 'c1-t0', 'c0-list', 'c0-t1', 'c1-cmd'];
const scene = (s: string): Scene => JSON.parse(readFileSync(RH(`${s}.json`), 'utf8')) as Scene;
const index = (): Shot[] => (existsSync(RH('frames/index.json')) ? JSON.parse(readFileSync(RH('frames/index.json'), 'utf8')) as Shot[] : []);
const CURSOR = 40; // число: маска курсора 40×40 от точки (move.spn / курсоры режима)
const BAR_Y = 0x240; // число: полоса cRealm (0, 0x240)

/** Приложение порта в сцене: то же сохранение, те же действия. */
async function sceneApp(s: Scene): Promise<AppSession> {
  const app = await loadedApp(join(workDir(), '..', s.save));
  await t3Do(app, ...s.acts);
  return app;
}
/** Строка полосы порта в точке: курсор туда, кадр цикла Realm. */
async function helpAt(app: AppSession, x: number, y: number): Promise<string | null> {
  await t3Do(app, `move ${x} ${y}`);
  app.tick(0);
  return app.realmBar.help ?? null;
}

/** Расхождения строки по сетке (сцена → «x,y» → почему). Пусто — все точки сошлись. */
const SCAN_MISMATCH: Record<string, Record<string, string>> = {};

describe('Realm: строка полосы в памяти эталона по сетке точек', () => {
  for (const sc of SCENES) {
    it.runIf(existsSync(RH(`${sc}.json`)))(`${sc}: строка +0x78 = строке полосы порта во всех точках (кроме записанных)`, async () => {
      const s = scene(sc), app = await sceneApp(s);
      expect(s.points.length).toBe(50 * 37); // число: сетка 8…792 × 8…584 шаг 16
      const bad: Record<string, string> = {};
      for (const [x, y, h] of s.points) {
        const p = await helpAt(app, x, y);
        if (p !== h) bad[`${x},${y}`] = `эталон ${JSON.stringify(h)}, порт ${JSON.stringify(p)}`;
      }
      console.log(`${sc}: ${s.points.length - Object.keys(bad).length}/${s.points.length}, строк ${new Set(s.points.map(p => p[2])).size}`);
      expect(Object.keys(bad).sort(), JSON.stringify(bad, null, 1)).toEqual(Object.keys(SCAN_MISMATCH[sc] ?? {}).sort());
    }, 600_000);
  }
  it('записи есть', () => { if (!SCENES.some(s => existsSync(RH(`${s}.json`)))) console.warn(`нет записей ${RH()} — снять: ${RECREATE_RH}`); });
});

function diff(f: Frame, ref: { width: number; rgba: Uint8Array }, skip: (x: number, y: number) => boolean, y0 = 0, y1 = 600): number {
  const a = frameToRgba(f);
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = 0; x < 800; x++) {
    if (skip(x, y)) continue;
    const i = (y * 800 + x) * 4, j = (y * ref.width + x) * 4; // число: RGBA, экран 800
    if (a[i] !== ref.rgba[j] || a[i + 1] !== ref.rgba[j + 1] || a[i + 2] !== ref.rgba[j + 2]) n++;
  }
  return n;
}

/** Остаток кадров (сцена-метка → пикселей и почему). */
const FRAME_RESIDUAL: Record<string, { n: number; why: string }> = {};

describe('Realm: кадры эталона (полоса и весь кадр, кроме курсора)', () => {
  const shots = index();
  it('кадры есть: не меньше 2 состояний', () => {
    if (!shots.length) { console.warn(`нет кадров ${RH('frames')} — снять: ${RECREATE_RH}`); return; }
    expect(new Set(shots.map(s => s.scene)).size).toBeGreaterThanOrEqual(2); // число: состояний
  });
  for (const sh of shots) {
    it(`${sh.scene}/${sh.tag} (${sh.at.join(', ')}): строка эталона ${JSON.stringify(sh.after.help)}`, async () => {
      const s = scene(sh.scene), app = await sceneApp(s);
      await t3Do(app, `move ${sh.at[0]} ${sh.at[1]}`, 'sleep 0.6');
      expect(app.realmBar.help ?? null).toBe(sh.after.help);
      const ref = png(RH('frames', sh.png));
      const cur = (x: number, y: number) => x >= sh.at[0] - 2 && y >= sh.at[1] - 2 && x < sh.at[0] + CURSOR && y < sh.at[1] + CURSOR;
      // серый пульс подсветки (FUN_081f8ff0) — по микросекундам системного времени эталона: фаза кадра неизвестна, берём ту из
      // 21 ступени (g = 20 … 0, шаг 12500 мкс), при которой кадр ближе всего
      let all = Infinity, bar = Infinity, phase = 0;
      for (let k = 0; k <= 20; k++) { // число: ступени пульса v = 0…20 (500000 / 0x30d4 / 2)
        app.realmUs = k * 12500; // число: шаг 0x30d4 мкс
        const f = app.render(), a = diff(f, ref, cur);
        if (a < all) { all = a; bar = diff(f, ref, cur, BAR_Y, 600); phase = k; }
      }
      console.log(`${sh.scene}/${sh.tag}: фаза пульса ${phase}, расхождение ${all}`);
      const r = FRAME_RESIDUAL[`${sh.scene}-${sh.tag}`];
      expect(bar, 'полоса').toBe(0);
      expect(all, r?.why ?? 'кадр').toBe(r?.n ?? 0);
    }, 120_000);
  }
});

describe('c1/cmd.png этапа 13: окно команды над провинцией 32 под курсором, «Attack» в полосе', () => {
  const C1 = join(workDir(), '13-playthrough/play/c1');
  it.runIf(existsSync(join(C1, 'cmd.png')))('весь кадр, кроме курсора, — 100 %', async () => {
    const app = await loadedApp(join(C1, 'cmd.tsg'));
    await t3Do(app, 'click 421 355', 'sleep 0.5', 'move 455 385', 'sleep 0.3', 'rclick 455 385', 'sleep 0.5', 'move 403 171', 'sleep 0.5');
    app.realmUs = 0; // фаза пульса: v = 0 → серый 20 — так на кадре эталона: (+2, +5, +2) в 565 к цвету карты
    const f = app.render(), ref = png(join(C1, 'cmd.png'));
    const cur = (x: number, y: number) => x >= 380 && x < 440 && y >= 150 && y < 210; // число: курсор эталона над кнопкой Attack
    expect(diff(f, ref, cur, BAR_Y, 600), 'полоса: «Attack»').toBe(0);
    expect(diff(f, ref, cur), 'весь кадр').toBe(0);
  }, 120_000);
});
